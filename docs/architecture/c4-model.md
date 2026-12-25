# C4 Model

**Project:** Token-Based Peer-to-Peer Learning Platform
**Sprint:** 2 – Requirements and Architecture (updated in the final stage to match the code, #226)
**Owner:** Arda Eyce (Architect)
**GitHub issues:** #93 (S2-D4), #94 (Context and Container), #95 (Component)

This document describes the architecture with the first three levels of the [C4 model](https://c4model.com/): System Context, Container, and Component. Each level zooms into one element of the level above, so the three diagrams use the same names. The diagrams are written in Mermaid, so GitHub renders them directly. They show what is built. The parts that were designed in Sprint 2 but are not in the code are listed in [§3.3](#33-designed-but-not-built).

**Notation:** blue boxes are people, the dark box is our system or one of its containers, grey boxes are external systems, and the cylinder is a data store. Every arrow is labelled with its purpose and protocol.

## 1. Level 1 – System Context

The platform is used by three kinds of people and depends on two external services. Pupils and educators are the same kind of account: one user can learn and teach. Administrators are platform operators with the `ADMIN` role.

```mermaid
flowchart TB
    pupil["<b>Pupil</b><br/>[Person]<br/>Searches and books lessons,<br/>pays with tokens, rates educators"]
    educator["<b>Educator</b><br/>[Person]<br/>Publishes lessons,<br/>confirms bookings, earns tokens"]
    admin["<b>Administrator</b><br/>[Person]<br/>Reviews and resolves disputes"]

    platform["<b>Token-Based Peer-to-Peer Learning Platform</b><br/>[Software System]<br/>Lesson marketplace with a token wallet,<br/>escrow ledger, bookings, disputes and ratings"]

    oauth["<b>Google / GitHub OAuth</b><br/>[External System]<br/>Verifies user identity"]
    video["<b>Jitsi Meet</b><br/>[External System]<br/>meet.jit.si; hosts the video room of a lesson"]

    pupil -- "Searches, books, disputes, rates<br/>[HTTPS]" --> platform
    educator -- "Publishes lessons, confirms, rates<br/>[HTTPS]" --> platform
    admin -- "Resolves disputes<br/>[HTTPS]" --> platform
    platform -- "Verifies provider tokens<br/>[HTTPS, OAuth 2.0]" --> oauth
    pupil -- "Joins the lesson room<br/>[HTTPS, browser]" --> video
    educator -- "Joins the lesson room<br/>[HTTPS, browser]" --> video

    classDef person fill:#08427b,stroke:#052e56,color:#ffffff
    classDef system fill:#1168bd,stroke:#0b4884,color:#ffffff
    classDef external fill:#999999,stroke:#6b6b6b,color:#ffffff
    class pupil,educator,admin person
    class platform system
    class oauth,video external
```

| Element | Responsibility | Interaction with the platform |
|---|---|---|
| Pupil | Finds and books lessons, opens disputes, rates educators | Web browser over HTTPS |
| Educator | Publishes listings, confirms bookings, rates pupils | Web browser over HTTPS |
| Administrator | Reviews and resolves disputes | Web browser over HTTPS, `ADMIN` role required |
| Google / GitHub OAuth | Proves the user's identity; the platform stores no passwords | The user signs in on GitHub's page; the platform exchanges the code for a token and reads the account ID. Google tokens can be verified, but there is no Google sign-in page |
| Jitsi Meet | Hosts the video room of a confirmed lesson | Not called by the platform: the API makes a random room link itself, with no account or key, and the two participants open it in the browser (ADR-06) |

**System boundary:** the platform owns users, lessons, bookings, the token ledger, disputes, ratings, messages, and the audit log. It does not own identities (OAuth) or video meetings: it calls the OAuth services and only links to Jitsi Meet rooms.

## 2. Level 2 – Containers

The platform is a modular monolith deployed with Docker Compose. In C4 terms it has five containers: four that run code (Web Server, Web Application, API Application, Scheduler Worker) and one that holds data (Database). The Web Application is built into the Web Server image and runs in the browser, so Docker Compose starts four services: `web`, `api`, `worker` and `db`. The API and the scheduler worker are two processes built from the same TypeScript code base, so business rules exist only once.

```mermaid
flowchart TB
    user["<b>User</b><br/>[Person]<br/>Pupil, educator or administrator"]

    subgraph platform ["Token-Based Peer-to-Peer Learning Platform"]
        proxy["<b>Web Server</b><br/>[Container: Nginx]<br/>Terminates TLS, serves the web app,<br/>forwards /api requests"]
        spa["<b>Web Application</b><br/>[Container: React, TypeScript, Vite]<br/>Single-page app that runs in the browser"]
        api["<b>API Application</b><br/>[Container: Node.js 24, NestJS, TypeScript]<br/>Implements openapi.yaml; business rules,<br/>escrow and ledger transactions"]
        worker["<b>Scheduler Worker</b><br/>[Container: Node.js 24, NestJS]<br/>Completes lessons after<br/>the dispute deadline"]
        db[("<b>Database</b><br/>[Container: PostgreSQL 16]<br/>Users, lessons, bookings,<br/>ledger, audit log")]
    end

    oauth["<b>Google / GitHub OAuth</b><br/>[External System]"]
    video["<b>Jitsi Meet</b><br/>[External System]"]

    user -- "Uses<br/>[HTTPS]" --> proxy
    proxy -- "Delivers static files" --> spa
    spa -- "Calls the REST API<br/>[JSON over HTTPS, Bearer JWT]" --> proxy
    proxy -- "Forwards /api/*<br/>[HTTP]" --> api
    api -- "Reads and writes<br/>[SQL, Prisma, TCP 5432]" --> db
    worker -- "Reads and writes<br/>[SQL, Prisma, TCP 5432]" --> db
    api -- "Verifies provider tokens<br/>[HTTPS]" --> oauth
    user -- "Joins lesson rooms from the link<br/>[HTTPS]" --> video
    user -- "Signs in on the GitHub page<br/>[HTTPS]" --> oauth

    classDef person fill:#08427b,stroke:#052e56,color:#ffffff
    classDef container fill:#438dd5,stroke:#2e6295,color:#ffffff
    classDef store fill:#438dd5,stroke:#2e6295,color:#ffffff
    classDef external fill:#999999,stroke:#6b6b6b,color:#ffffff
    class user person
    class proxy,spa,api,worker container
    class db store
    class oauth,video external
```

| Container | Technology | Responsibility | Interfaces |
|---|---|---|---|
| Web Server | Nginx | Terminates HTTPS, serves the built web app, forwards `/api/*` to the API | HTTPS 443 for users; HTTP to the API inside the Docker network |
| Web Application | React, TypeScript, Vite | Screens from the Figma prototype ([docs/ux](../ux/README.md)); keeps the session in the browser (ADR-11) | Calls the REST API described by [openapi.yaml](../../openapi.yaml) |
| API Application | Node.js 24, NestJS, TypeScript, Prisma | Implements the operations of `openapi.yaml` listed in §3.1; validates input; runs escrow and ledger changes in database transactions | REST/JSON under `/api`, Bearer JWT, errors as `application/problem+json` |
| Scheduler Worker | Node.js 24, NestJS (same code base, no HTTP port) | Completes lessons after the dispute deadline and pays the educator (US-12) | No public interface; uses the same services and database as the API |
| Database | PostgreSQL 16 | Single source of truth; balances are derived from ledger entries | SQL over TCP 5432, reachable only inside the Docker network |

## 3. Level 3 – Components of the API Application

The API is divided into NestJS modules in `backend/src`. Each module owns its database tables and exposes services to the other modules; a module does not reach into another module's repository. The users are the one shared store: sign-in, the profile and the lesson search import the small `UsersStoreModule`, because sign-in creates the account that the profile edits. Only the Wallet and Ledger module writes ledger entries, which keeps every token movement in one place (BR-03, NFR-07). All repositories reach the database through the Database access component; the diagram does not draw an arrow for each of them.

```mermaid
flowchart TB
    spa["<b>Web Application</b><br/>[Container: React]"]
    worker["<b>Scheduler Worker</b><br/>[Container]<br/>Lesson completion job"]

    subgraph api ["API Application [Container: Node.js, NestJS]"]
        auth["<b>Auth</b><br/>[Component]<br/>GitHub sign-in, JWT,<br/>administrator list"]
        users["<b>Users</b><br/>[Component]<br/>Accounts, profile,<br/>weekly availability"]
        guards["<b>Access Guards</b><br/>[Component]<br/>Bearer token and ADMIN role"]
        lessons["<b>Lessons</b><br/>[Component]<br/>Listings, search, price guidance"]
        bookings["<b>Bookings and Escrow</b><br/>[Component]<br/>Booking life cycle, escrow,<br/>Jitsi room link"]
        disputes["<b>Disputes</b><br/>[Component]<br/>Dispute window, admin resolution"]
        ratings["<b>Ratings</b><br/>[Component]<br/>One rating per lesson, scores"]
        messages["<b>Messages</b><br/>[Component]<br/>Booking messages"]
        ledger["<b>Wallet and Ledger</b><br/>[Component]<br/>Only writer of ledger entries,<br/>derived balances"]
        audit["<b>Audit Log</b><br/>[Component]<br/>Append-only record of<br/>administrator decisions"]
        database["<b>Database access</b><br/>[Component]<br/>Prisma client and unit of work,<br/>used by the repositories<br/>of every module"]
    end

    db[("<b>Database</b><br/>[PostgreSQL]")]
    oauth["<b>Google / GitHub OAuth</b><br/>[External]"]

    spa -- "REST/JSON, sign-in" --> auth
    spa -- "REST/JSON, Bearer JWT" --> guards
    guards --> users
    guards --> lessons
    guards --> bookings
    guards --> disputes
    guards --> ratings
    guards --> messages
    guards --> ledger

    auth -- "verifies token" --> oauth
    auth -- "finds or creates account" --> users
    auth -- "WELCOME_GRANT" --> ledger
    users -- "rating summary" --> ratings
    lessons -- "educator availability" --> users
    lessons -- "educator rating" --> ratings
    bookings -- "reads listing price" --> lessons
    bookings -- "ESCROW_HOLD / RELEASE / REFUND" --> ledger
    disputes -- "locks booking, resolves" --> bookings
    disputes -- "records decision" --> audit
    ratings -- "checks COMPLETED status" --> bookings
    messages -- "checks participants" --> bookings
    worker -- "completes lessons" --> bookings
    database -- "SQL" --> db

    classDef component fill:#85bbf0,stroke:#5d82a8,color:#000000
    classDef container fill:#438dd5,stroke:#2e6295,color:#ffffff
    classDef external fill:#999999,stroke:#6b6b6b,color:#ffffff
    class auth,guards,users,lessons,bookings,disputes,ratings,messages,ledger,audit,database component
    class spa,worker,db container
    class oauth external
```

### 3.1 Component responsibilities and interfaces

The operation IDs are the `operationId` values in [openapi.yaml](../../openapi.yaml). The folders are in `backend/src`.

| Component | Folder | Responsibility | Provided interface (API operations) | Uses | Stories |
|---|---|---|---|---|---|
| Auth | `auth` | Runs the GitHub sign-in (redirect, `state` cookie, code exchange with the client secret), verifies provider tokens, creates the account on first sign-in, gives the `ADMIN` role to the accounts in `ADMIN_IDENTITIES` and issues a short-lived JWT | `startGithubSignIn`, `finishGithubSignIn`, `loginUser` | OAuth verifier or stub, Users, Wallet and Ledger | US-01, US-03 |
| Users | `users` | Stores the accounts and the profile: name, bio, skills, interests and weekly availability; rejects a range that ends before it starts; locks the user row while it replaces the availability | `getMyProfile`, `updateMyProfile` | Ratings (own average) | US-02 |
| Access Guards | `common/auth` | Checks the Bearer token on every protected request and the `ADMIN` role for `/admin/*` | Internal only | – | NFR-05 |
| Lessons | `lessons` | Stores listings, computes the suggested price and the ±50% range, searches by subject, level, maximum price, minimum rating and time. The time search keeps educators whose weekly availability overlaps the range, read in `AVAILABILITY_TIME_ZONE` | `searchLessons`, `createLesson`, `getPriceSuggestion` | Users (availability), Ratings (educator average) | US-06, US-07, US-08 |
| Bookings and Escrow | `bookings` | Owns the booking state machine; copies `tokenCost` from the listing; holds, releases and refunds tokens in one transaction with the booking change; makes the meeting link with a random room name (`VIDEO_PROVIDER`: `jitsi`, or a stub link that does not open) without an external call | `createBooking`, `listBookings`, `getBooking`, `confirmBooking`, `cancelBooking` | Lessons, Wallet and Ledger | US-09, US-10, US-11, US-12, US-15 |
| Disputes | `disputes` | Accepts disputes until `disputeDeadline`; lets administrators resolve them with refund, release or no-show | `openDispute`, `listDisputes`, `resolveDispute` | Bookings and Escrow, Audit Log | US-13, US-14 |
| Ratings | `ratings` | Accepts one rating per participant per completed lesson and computes the average. The average is read through `RatingsStoreModule`, which does not depend on Bookings, so there is no circular dependency | `rateBooking` | Bookings and Escrow | US-17 |
| Messages | `messages` | Stores text messages of a booking; only its two participants can read or send them. The API is ready, there is no screen | `listBookingMessages`, `sendBookingMessage` | Bookings and Escrow | US-20 |
| Wallet and Ledger | `wallet` | The only component that writes ledger entries; derives `tokenBalance` and `heldTokens`; rejects movements that would make a balance negative; prevents duplicate entries | `getWalletBalance`, `listWalletTransactions` | – | US-03, US-04, US-05 |
| Audit Log | `audit` | Append-only record of administrator decisions. Token movements are not copied here, because the ledger is append-only itself | Internal only | – | US-14 |
| Database access | `database` | Opens the Prisma client and runs a unit of work as one database transaction; chooses the PostgreSQL or the in-memory repositories (ADR-10) | Internal only | Database | NFR-07 |

### 3.2 Scheduler worker job

The worker has no HTTP interface. It runs one job that calls the same service as the API.

| Job | Schedule | What it does | Safety rule |
|---|---|---|---|
| Lesson completion | Every `AUTO_COMPLETE_INTERVAL_SECONDS` (60 by default) | Completes `CONFIRMED` bookings whose `disputeDeadline` has passed and pays the educator with `ESCROW_RELEASE` | Locks the booking row and checks the status again; the unique ledger key `release:{bookingId}` makes a second run harmless (BR-13, NFR-08) |

Without `DATABASE_URL` (local development and unit tests) the data is in the memory of the API process, so the API runs this job itself.

### 3.3 Designed but not built

These parts are in the Sprint 2 design and in `openapi.yaml`, but not in the code. The final scope is in [product-backlog.md](../product-backlog.md#7-final-scope).

| Part | Story | Status | What is prepared |
|---|---|---|---|
| Public profile of another user, `getUserProfile` | – | Not built; no story in the final scope needs it | The profile data and the rating summary |
| Notifications: confirmation and reminder emails | US-16 (#125) | Outside the final scope | `EMAIL_PROVIDER` and `SMTP_URL` settings, the `mailpit` service, `bookings.reminder_sent_at` |
| Content: free lessons, files and usage counting | US-18 (#127) | Outside the final scope | The `uploads` Docker volume |
| Content reward job | US-19 (#128) | Outside the final scope | The `CONTENT_REWARD` ledger type |
| Reports and the audit log screen | US-21 (#130) | Outside the final scope | The `audit_logs` table, filled by dispute decisions |

## 4. Consistency between the levels

| Context element | Container | Components |
|---|---|---|
| Pupil, Educator, Administrator | Web Application through the Web Server | All components with a provided interface |
| Google / GitHub OAuth | API Application; the user's browser for the GitHub page | Auth |
| Jitsi Meet | Opened by the users in the browser | Bookings and Escrow makes the room link |
| – | Scheduler Worker | Bookings and Escrow, Wallet and Ledger |
| – | Database | Every component through its own tables |
