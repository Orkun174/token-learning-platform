# Sequence Diagrams

**Project:** Token-Based Peer-to-Peer Learning Platform
**Sprint:** 2 – Requirements and Architecture (updated in the final stage to match the code, #226)
**Owner:** Arda Eyce (Architect)
**GitHub issue:** #97 (UML sequence diagrams), part of #93

These diagrams show how the components from the [C4 model](c4-model.md) work together in the three most important flows. Requests and responses use the paths and error codes of [openapi.yaml](../../openapi.yaml). `BEGIN` and `COMMIT` mark one PostgreSQL transaction: everything between them succeeds or fails together.

## 1. GitHub sign-in with the welcome grant (US-01, US-03)

The user signs in on GitHub's own page (OAuth 2.0 authorization code flow). The client secret stays in the API, and the access token of the platform never appears in an address. On the first sign-in the account, the wallet and the welcome grant are created in one transaction. The `welcome:{userId}` unique key means the grant can never be paid twice, even if the same request arrives twice (FR-06, NFR-08).

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant W as Web Application
    participant A as Auth
    participant G as GitHub
    participant L as Wallet and Ledger
    participant D as Database

    U->>W: Click "Continue with GitHub"
    W->>A: Browser opens GET /auth/github/start
    A-->>W: 302 to GitHub with a random state, also kept in an HttpOnly cookie
    W->>G: Sign-in page of GitHub
    U->>G: Signs in and allows the application
    G-->>W: 302 to /auth/callback?code&state
    W->>A: POST /auth/github/callback {code, state}
    alt state does not match the cookie
        A-->>W: 400 INVALID_OAUTH_STATE
        W-->>U: Show "Start the sign-in again"
    else state matches
        A->>G: Exchange the code with the client secret
        G-->>A: GitHub access token
        A->>G: GET /user with the token
        G-->>A: Numeric account ID
        A->>D: Find user by provider and account ID
        alt First sign-in
            A->>D: BEGIN
            A->>D: Insert user (role USER), ON CONFLICT DO NOTHING
            A->>L: Grant welcome balance
            L->>D: Insert wallet
            L->>D: Insert transaction WELCOME_GRANT, key welcome:{userId}
            L->>D: Entries: platform AVAILABLE -10, user AVAILABLE +10
            A->>D: COMMIT
        end
        opt Account is listed in ADMIN_IDENTITIES
            A->>D: Set role ADMIN
        end
        A-->>W: 200 AuthSession {accessToken, userId, role, isNewUser}
        W->>L: GET /wallet/balance
        L->>D: Sum AVAILABLE and HELD entries
        L-->>W: 200 {tokenBalance, heldTokens}
        W-->>U: Show the lessons and the balance
    end
```

**Notes:**

- The `state` cookie lives for 10 minutes and works once, so a sign-in cannot be finished in another browser or repeated. No GitHub scope is requested: the platform stores only the account ID.
- `POST /auth/login` with a provider token still exists. Tests and the demo mode use it with the stub verifier, and it is the way a Google token is checked; a Google sign-in page is not built.
- If two requests create the same account at once, only one inserts the user and the grant; the other one signs in to the stored account.
- The access token is a short-lived JWT signed by the API. The web application keeps the session in `localStorage` ([ADR-11](decisions.md#adr-11-sign-in-session-kept-in-localstorage)) and sends the token as `Authorization: Bearer` on every request.
- No password is stored; the user is identified by the provider and the provider's account ID (NFR-06).

## 2. Booking, confirmation with escrow, and completion (US-09, US-10, US-12)

The pupil requests a slot, the educator confirms it, and the scheduler completes the lesson when the dispute window has passed, 24 hours after the lesson ends by default. Tokens move only at confirmation (hold) and at completion (release).

```mermaid
sequenceDiagram
    autonumber
    actor P as Pupil
    actor E as Educator
    participant W as Web Application
    participant B as Bookings and Escrow
    participant L as Wallet and Ledger
    participant S as Scheduler Worker
    participant D as Database

    P->>W: Choose a lesson and a time
    W->>B: POST /bookings {lessonId, startsAt}
    B->>D: Read lesson, educator and pupil balance
    alt Own lesson or repeat limit reached
        B-->>W: 403 SELF_BOOKING_NOT_ALLOWED or REPEAT_LIMIT_REACHED
    else Slot taken or balance below the price
        B-->>W: 409 SLOT_UNAVAILABLE or INSUFFICIENT_TOKENS
    else Request is valid
        B->>D: Insert booking PENDING, tokenCost = lesson price
        B-->>W: 201 Booking {status: PENDING}
    end

    E->>W: Confirm the request
    W->>B: POST /bookings/{bookingId}/confirm
    B->>D: BEGIN
    B->>D: SELECT booking FOR UPDATE
    alt Booking is not PENDING
        B->>D: ROLLBACK
        B-->>W: 409 INVALID_STATUS_TRANSITION
    else Booking is PENDING
        B->>L: Hold tokenCost from the pupil
        L->>D: Lock pupil wallet and check AVAILABLE >= tokenCost
        L->>D: Insert ESCROW_HOLD, key hold:{bookingId}
        L->>D: Entries: pupil AVAILABLE -10, pupil HELD +10
        B->>B: Make a random Jitsi room link, no external call
        B->>D: Status CONFIRMED, meetingLink, disputeDeadline = endsAt + dispute window
        B->>D: COMMIT
        B-->>W: 200 Booking {status: CONFIRMED, meetingLink, disputeDeadline}
    end

    Note over P,E: The lesson takes place through the meeting link

    loop Every AUTO_COMPLETE_INTERVAL_SECONDS (60 by default), for each due booking
        S->>B: completeDueBookings()
        B->>D: Find CONFIRMED bookings with disputeDeadline <= now
        B->>D: BEGIN
        B->>D: SELECT booking FOR UPDATE
        alt Still CONFIRMED (no dispute was opened)
            B->>L: Release the held tokens to the educator
            L->>D: Insert ESCROW_RELEASE, key release:{bookingId}
            L->>D: Entries: pupil HELD -10, educator AVAILABLE +10
            B->>D: Status COMPLETED
        else Status changed meanwhile
            B->>B: Leave this booking unchanged
        end
        B->>D: COMMIT
    end
```

**Notes:**

- The price is read from the lesson on the server; the request contains no price (BR-01).
- The balance is checked again inside the confirm transaction, because it may have changed since the request. If it is now too low, the transaction is rolled back and 409 `INSUFFICIENT_TOKENS` is returned.
- The meeting link is a random Jitsi Meet room name made inside the API, so confirming never waits for the video service (BR-11). Confirmation emails (US-16) are outside the final scope.
- If a dispute request is changing the booking at the same moment, `FOR UPDATE` makes the job wait for it. The job then reads the status again, sees `DISPUTED` and does not pay (BR-13).
- A booking that fails is logged and stays `CONFIRMED`, so the next run tries again; the other bookings still complete.

## 3. Dispute and administrator resolution (US-13, US-14)

A pupil can open a dispute from the start of the lesson until `disputeDeadline`. The tokens stay held until an administrator decides.

```mermaid
sequenceDiagram
    autonumber
    actor P as Pupil
    actor A as Administrator
    participant W as Web Application
    participant G as Access Guards
    participant X as Disputes
    participant B as Bookings and Escrow
    participant L as Wallet and Ledger
    participant U as Audit Log
    participant D as Database

    P->>W: Report a problem with the lesson
    W->>X: POST /bookings/{bookingId}/disputes {reason, details}
    X->>D: BEGIN
    X->>B: markDisputed(bookingId)
    B->>D: SELECT booking FOR UPDATE
    alt Not the pupil of the booking
        X->>D: ROLLBACK
        X-->>W: 403 FORBIDDEN
    else A dispute already exists
        X->>D: ROLLBACK
        X-->>W: 409 DISPUTE_ALREADY_EXISTS
    else now > disputeDeadline
        X->>D: ROLLBACK
        X-->>W: 409 DISPUTE_WINDOW_CLOSED
    else Booking is CONFIRMED and the window is open
        B->>D: Booking DISPUTED (tokens stay held)
        X->>D: Insert dispute OPEN
        X->>D: COMMIT
        X-->>W: 201 Dispute {status: OPEN}
    end

    A->>W: Open the disputes queue
    W->>G: GET /admin/disputes?status=OPEN
    G->>G: Check the ADMIN role
    G->>X: Forward the request
    X-->>W: 200 [Dispute]

    A->>W: Choose "Refund pupil", "Pay educator" or "No-show"
    W->>G: POST /admin/disputes/{disputeId}/resolution {decision, note}
    alt User is not an administrator
        G-->>W: 403 ADMIN_ROLE_REQUIRED
    else User is an administrator
        G->>X: Forward the request
        X->>D: BEGIN
        X->>D: SELECT dispute FOR UPDATE
        alt Dispute is not OPEN
            X->>D: ROLLBACK
            X-->>W: 409 DISPUTE_ALREADY_RESOLVED
        else decision = RESOLVED_RELEASE
            X->>B: Resolve the booking, locked FOR UPDATE
            B->>L: ESCROW_RELEASE, key release:{bookingId}
            B->>D: Booking COMPLETED
            X->>D: Dispute RESOLVED_RELEASE
        else decision = RESOLVED_REFUND
            X->>B: Resolve the booking, locked FOR UPDATE
            B->>L: ESCROW_REFUND, key refund:{bookingId}
            B->>D: Booking CANCELLED
            X->>D: Dispute RESOLVED_REFUND
        else decision = NO_SHOW (educator did not attend)
            X->>B: Resolve the booking, locked FOR UPDATE
            B->>L: ESCROW_REFUND, key refund:{bookingId}
            B->>D: Booking NO_SHOW
            X->>D: Dispute RESOLVED_REFUND
        end
        X->>U: DISPUTE_RESOLVED with decision, note and admin ID
        U->>D: Insert audit log entry
        X->>D: COMMIT
        X-->>W: 200 Dispute
    end
```

**Notes:**

- The administrator never edits a balance. Every decision is an escrow ledger transaction written in the same database transaction as the status changes (BR-03, FR-21).
- The `release:` and `refund:` keys of a booking can each exist only once, and a booking has either a release or a refund, never both. A double click on "Refund pupil" therefore cannot pay twice (NFR-08).
- The same row lock as in flow 2 guarantees that the automatic completion and a dispute cannot both succeed (BR-13).
