# Data Model

**Project:** Token-Based Peer-to-Peer Learning Platform
**Sprint:** 2 – Requirements and Architecture (updated in the final stage to match the code, #226)
**Owner:** Arda Eyce (Architect)
**GitHub issue:** #96 (UML class diagram and database schema), part of #93

This document describes the domain model in two views. The UML class diagram shows the domain objects, their behavior and their relationships. The ER diagram shows how the same objects are stored in PostgreSQL, with keys and the constraints that protect the business rules. Field names match the schemas in [openapi.yaml](../../openapi.yaml); the database uses `snake_case` for the same fields. Content, content views and reports (US-18, US-19, US-21) are outside the final scope, so they are in neither diagram.

## 1. UML class diagram

```mermaid
classDiagram
    direction LR

    class User {
        +String id
        +String email
        +String displayName
        +String bio
        +String[] skills
        +String[] interests
        +UserRole role
        +AuthProvider provider
        +String providerSubject
        +DateTime createdAt
        +updateProfile(ProfileUpdate) void
        +ratingAverage() Number
    }
    class AvailabilitySlot {
        +DayOfWeek dayOfWeek
        +Time startTime
        +Time endTime
        +overlaps(DateTime start, DateTime end) Boolean
    }
    class Wallet {
        +String id
        +WalletKind kind
        +tokenBalance() Integer
        +heldTokens() Integer
    }
    class LedgerTransaction {
        +String id
        +LedgerEntryType type
        +String uniqueKey
        +String bookingId
        +ActorType createdBy
        +Integer sequence
        +DateTime createdAt
        +isBalanced() Boolean
    }
    class LedgerEntry {
        +String id
        +LedgerAccount account
        +Integer amount
    }
    class Lesson {
        +String id
        +String subject
        +LessonLevel level
        +Integer durationMinutes
        +Integer price
        +String description
        +Boolean active
        +priceIndicator(Integer suggested) PriceIndicator
    }
    class Booking {
        +String id
        +DateTime startsAt
        +DateTime endsAt
        +Integer tokenCost
        +BookingStatus status
        +String meetingLink
        +DateTime disputeDeadline
        +confirm() void
        +cancel() void
        +complete() void
        +openDispute(NewDispute) Dispute
    }
    class Dispute {
        +String id
        +DisputeReason reason
        +String details
        +DisputeStatus status
        +DisputeDecision decision
        +String note
        +String resolvedBy
        +DateTime createdAt
        +DateTime resolvedAt
        +resolve(DisputeDecision, String note) void
    }
    class Rating {
        +String id
        +Integer score
        +String comment
        +DateTime createdAt
    }
    class Message {
        +String id
        +String text
        +DateTime createdAt
    }
    class AuditLog {
        +String id
        +String action
        +ActorType actorType
        +String targetType
        +String targetId
        +String details
        +DateTime createdAt
    }

    class BookingStatus {
        <<enumeration>>
        PENDING
        CONFIRMED
        COMPLETED
        CANCELLED
        NO_SHOW
        DISPUTED
    }
    class LedgerEntryType {
        <<enumeration>>
        WELCOME_GRANT
        ESCROW_HOLD
        ESCROW_RELEASE
        ESCROW_REFUND
        CONTENT_REWARD
        ADMIN_CORRECTION
    }
    class DisputeDecision {
        <<enumeration>>
        RESOLVED_REFUND
        RESOLVED_RELEASE
        NO_SHOW
    }

    User "0..1" -- "1" Wallet : owns
    User "1" *-- "0..*" AvailabilitySlot : is available in
    User "1" -- "0..*" Lesson : teaches
    User "1" -- "0..*" Booking : books as pupil
    Lesson "1" -- "0..*" Booking : is booked as
    Booking "1" -- "0..1" Dispute : may have
    Booking "1" -- "0..2" Rating : is rated by participants
    Booking "1" *-- "0..*" Message : contains
    Booking "1" -- "0..*" LedgerTransaction : escrow movements
    LedgerTransaction "1" *-- "2..*" LedgerEntry : balanced entries
    Wallet "1" -- "0..*" LedgerEntry : is changed by
    User "1" -- "0..*" Rating : gives and receives
    User "1" -- "0..*" Message : sends
    User "0..1" -- "0..*" Dispute : resolves as admin
    User "0..1" -- "0..*" AuditLog : acts in
    User "1" -- "0..*" Booking : teaches in
    Booking ..> BookingStatus
    LedgerTransaction ..> LedgerEntryType
    Dispute ..> DisputeDecision
```

### 1.1 Classes

| Class | Meaning | Important rules |
|---|---|---|
| User | One account that can learn and teach. `ADMIN` is given at sign-in to the accounts listed in `ADMIN_IDENTITIES` | Created on first OAuth sign-in; identified by `provider` + `providerSubject`, no password (NFR-06) |
| AvailabilitySlot | A weekly time range of a user | `endTime` must be later than `startTime` (`INVALID_AVAILABILITY_RANGE`) |
| Wallet | Token account of a user; one extra `PLATFORM` wallet is the source of new tokens | Balances are never stored; they are computed from ledger entries (BR-03) |
| LedgerTransaction | One logical token movement, for example "hold 10 tokens for booking bkg-9901" | Its entries add up to zero; `uniqueKey` makes it happen at most once (NFR-08) |
| LedgerEntry | One line of a transaction that changes one wallet's available or held tokens | Never updated or deleted; a correction is a new `ADMIN_CORRECTION` transaction (BR-03) |
| Lesson | A listing of an educator | `price` within ±50% of the suggested price (BR-05) |
| Booking | A pupil's reservation of a lesson slot | `tokenCost` is copied from the lesson (BR-01); status changes follow §3 |
| Dispute | A pupil's complaint about a confirmed lesson | At most one per booking; opened until `disputeDeadline` (BR-08) |
| Rating | A score from one participant about the other | One per participant per completed booking (BR-09) |
| Message | A text message inside a booking | Only the pupil and the educator of the booking can read and send |
| AuditLog | Append-only record of administrator decisions, for example `DISPUTE_RESOLVED` | Never updated or deleted. The ledger is append-only itself, so its movements are not copied here |

## 2. Database schema (ER diagram)

```mermaid
erDiagram
    USERS |o--|| WALLETS : owns
    USERS ||--o{ AVAILABILITY_SLOTS : has
    USERS ||--o{ LESSONS : teaches
    USERS ||--o{ BOOKINGS : "books as pupil"
    LESSONS ||--o{ BOOKINGS : "is booked as"
    BOOKINGS ||--o| DISPUTES : "may have"
    BOOKINGS ||--o{ RATINGS : "is rated in"
    BOOKINGS ||--o{ MESSAGES : contains
    BOOKINGS ||--o{ LEDGER_TRANSACTIONS : "escrow for"
    LEDGER_TRANSACTIONS ||--|{ LEDGER_ENTRIES : contains
    WALLETS ||--o{ LEDGER_ENTRIES : "changed by"
    USERS ||--o{ BOOKINGS : "teaches in"
    USERS |o--o{ DISPUTES : "resolves as admin"
    USERS ||--o{ RATINGS : "gives and receives"
    USERS ||--o{ MESSAGES : sends
    USERS |o--o{ AUDIT_LOGS : "acts in"

    USERS {
        varchar id PK
        varchar email UK "may be NULL"
        varchar display_name
        text bio
        text[] skills
        text[] interests
        UserRole role "USER or ADMIN"
        AuthProvider provider "google or github"
        varchar provider_subject "UK with provider"
        timestamptz created_at
    }
    AVAILABILITY_SLOTS {
        varchar id PK
        varchar user_id FK
        DayOfWeek day_of_week
        time start_time
        time end_time "CHECK end_time > start_time"
    }
    WALLETS {
        varchar id PK
        varchar user_id FK,UK "NULL for the platform wallet"
        WalletKind kind "USER or PLATFORM"
    }
    LEDGER_TRANSACTIONS {
        varchar id PK
        integer sequence UK "write order"
        LedgerEntryType type
        varchar unique_key UK "for example hold:bkg-9901"
        varchar booking_id FK "NULL when not escrow"
        ActorType created_by "USER, ADMIN or SYSTEM"
        timestamptz created_at
    }
    LEDGER_ENTRIES {
        varchar id PK
        varchar transaction_id FK
        varchar wallet_id FK
        LedgerAccount account "AVAILABLE or HELD"
        integer amount "signed, never 0"
    }
    LESSONS {
        varchar id PK
        varchar educator_id FK
        varchar subject
        LessonLevel level
        integer duration_minutes "CHECK 15 to 180"
        integer price "CHECK price >= 1"
        text description
        boolean active
        timestamptz created_at
    }
    BOOKINGS {
        varchar id PK
        varchar lesson_id FK
        varchar pupil_id FK
        varchar educator_id FK
        timestamptz starts_at
        timestamptz ends_at
        integer token_cost "copied from lessons.price"
        BookingStatus status
        varchar meeting_link
        timestamptz dispute_deadline "ends_at + DISPUTE_WINDOW_HOURS"
        timestamptz reminder_sent_at "for US-16, not used yet"
        timestamptz created_at
    }
    DISPUTES {
        varchar id PK
        varchar booking_id FK,UK
        DisputeReason reason
        text details
        DisputeStatus status "OPEN, RESOLVED_REFUND, RESOLVED_RELEASE"
        DisputeDecision decision "NULL while OPEN"
        text note
        varchar resolved_by FK
        timestamptz created_at
        timestamptz resolved_at
    }
    RATINGS {
        varchar id PK
        varchar booking_id FK "UK with rater_id"
        varchar rater_id FK
        varchar ratee_id FK
        smallint score "CHECK 1 to 5"
        text comment
        timestamptz created_at
    }
    MESSAGES {
        varchar id PK
        varchar booking_id FK
        varchar sender_id FK
        varchar text "max 2000"
        timestamptz created_at
    }
    AUDIT_LOGS {
        varchar id PK
        varchar action
        ActorType actor_type "USER, ADMIN, SYSTEM"
        varchar actor_id FK "NULL for SYSTEM"
        varchar target_type
        varchar target_id
        jsonb details
        timestamptz created_at
    }
```

### 2.1 Constraints that protect the business rules

| Constraint | Rule it protects |
|---|---|
| `UNIQUE (provider, provider_subject)` on `users` | One account per OAuth identity, so the welcome grant cannot be collected twice |
| `UNIQUE (unique_key)` on `ledger_transactions` | Every logical movement happens at most once (NFR-08). Keys: `welcome:{userId}`, `hold:{bookingId}`, `release:{bookingId}`, `refund:{bookingId}` |
| Trigger checked at commit: a transaction has at least two entries and they add up to 0 | Tokens are never created or lost; new tokens come only from the platform wallet (BR-04) |
| Trigger checked at commit: a user wallet's `AVAILABLE` and `HELD` sums stay ≥ 0. Writing an entry locks its wallet row | No negative balance (BR-02), also when two requests use the same wallet at once |
| Trigger that rejects `UPDATE` and `DELETE` on `ledger_transactions`, `ledger_entries` and `audit_logs` | Corrections only with compensating entries (BR-03); the audit log cannot be changed |
| `UNIQUE (booking_id)` on `disputes` | At most one dispute per booking |
| Partial unique index: one `PLATFORM` wallet; check: a `USER` wallet always has a user | There is a single source of new tokens (BR-04) |
| `UNIQUE (booking_id, rater_id)` on `ratings` | One rating per participant per lesson (BR-09) |
| Partial unique index on `bookings (educator_id, starts_at)` where status is `PENDING`, `CONFIRMED` or `DISPUTED` | Two active bookings cannot start at the same time (`SLOT_UNAVAILABLE`). The API also checks for bookings that overlap with a different start time |
| Index on `bookings (status, dispute_deadline)` | Fast lookup for the lesson completion job |
| Index on `lessons (subject, level, price)` | Lesson search within 2 seconds (NFR-03) |

### 2.2 How balances are computed

Every token movement is a `ledger_transactions` row with two or more `ledger_entries` that add up to zero. Each entry changes either the `AVAILABLE` or the `HELD` part of one wallet.

| Transaction type | Entries (example with a 10-token lesson) |
|---|---|
| `WELCOME_GRANT` | Platform wallet `AVAILABLE` −10, user `AVAILABLE` +10 |
| `ESCROW_HOLD` | Pupil `AVAILABLE` −10, pupil `HELD` +10 |
| `ESCROW_RELEASE` | Pupil `HELD` −10, educator `AVAILABLE` +10 |
| `ESCROW_REFUND` | Pupil `HELD` −10, pupil `AVAILABLE` +10 |
| `CONTENT_REWARD` (US-19, not used yet) | Platform wallet `AVAILABLE` −n, educator `AVAILABLE` +n |
| `ADMIN_CORRECTION` (not used yet) | Any balanced pair of entries, always with an audit log entry |

`tokenBalance` in `GET /wallet/balance` is the sum of the user's `AVAILABLE` entries, and `heldTokens` is the sum of the user's `HELD` entries. `GET /wallet/transactions` lists the user's entries with the type of their transaction. Because the balance is a sum and not a stored number, it cannot drift away from the history (NFR-07).

### 2.3 Where the schema is implemented

The schema is in [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma), and the migrations that create it are in [`backend/prisma/migrations/`](../../backend/prisma/migrations/). Prisma creates the tables, keys and indexes. The check constraints, partial unique indexes and triggers of §2.1 are written by hand at the end of the first migration, because Prisma cannot describe them. The API container applies the migrations with `prisma migrate deploy` before it starts ([deployment.md](deployment.md)).

- Fields with a fixed list of values (`role`, `status`, `level`, `day_of_week` and others) are PostgreSQL enum types.
- `availability_slots` has no time zone. The lesson search reads the slots in one platform zone, `AVAILABILITY_TIME_ZONE` (`Europe/Istanbul` by default).
- `email` may be empty, because a GitHub account can hide its email address.
- `ledger_transactions.sequence` keeps the order in which movements were written.
- The API reads and writes these tables through one repository per module (ADR-10). `backend/src/database/` holds the Prisma client and the unit of work.
- `contents`, `content_views` and `reports` are not created yet. Their stories are outside the final scope; a later migration adds them when they are built.

The test `backend/src/database/migrations.spec.ts` applies the migrations to an empty PostgreSQL database (PGlite) and checks each rule of §2.1.

## 3. Booking state machine

The booking status changes only through these transitions. Any other request returns 409 `INVALID_STATUS_TRANSITION`. Each transition that moves tokens writes its ledger transaction in the same database transaction as the status change.

```mermaid
stateDiagram-v2
    [*] --> PENDING : createBooking
    PENDING --> CONFIRMED : confirmBooking, ESCROW_HOLD
    PENDING --> CANCELLED : cancelBooking, no tokens moved
    CONFIRMED --> CANCELLED : cancelBooking, ESCROW_REFUND
    CONFIRMED --> DISPUTED : openDispute from startsAt to disputeDeadline
    CONFIRMED --> COMPLETED : scheduler after disputeDeadline, ESCROW_RELEASE
    DISPUTED --> COMPLETED : resolveDispute RESOLVED_RELEASE, ESCROW_RELEASE
    DISPUTED --> CANCELLED : resolveDispute RESOLVED_REFUND, ESCROW_REFUND
    DISPUTED --> NO_SHOW : resolveDispute NO_SHOW, ESCROW_REFUND
    COMPLETED --> [*]
    CANCELLED --> [*]
    NO_SHOW --> [*]
```

| From | To | Triggered by | Ledger transaction |
|---|---|---|---|
| – | `PENDING` | Pupil, `createBooking` | None; the balance is only checked |
| `PENDING` | `CONFIRMED` | Educator, `confirmBooking` | `ESCROW_HOLD`; `disputeDeadline` = `endsAt` + `DISPUTE_WINDOW_HOURS` (24 by default) |
| `PENDING` | `CANCELLED` | Either participant, `cancelBooking` | None |
| `CONFIRMED` | `CANCELLED` | Either participant, `cancelBooking`, before `startsAt`; afterwards only a dispute is possible | `ESCROW_REFUND` |
| `CONFIRMED` | `DISPUTED` | Pupil, `openDispute`, from `startsAt` until `disputeDeadline` | None; tokens stay held |
| `CONFIRMED` | `COMPLETED` | Scheduler, after `disputeDeadline` | `ESCROW_RELEASE` |
| `DISPUTED` | `COMPLETED` | Administrator, `RESOLVED_RELEASE` | `ESCROW_RELEASE` |
| `DISPUTED` | `CANCELLED` | Administrator, `RESOLVED_REFUND` | `ESCROW_REFUND` |
| `DISPUTED` | `NO_SHOW` | Administrator, `NO_SHOW` | `ESCROW_REFUND` |

## 4. Personal data

Personal data is limited to what the features need (NFR-22): email, display name, bio, skills, interests, availability and messages. Sign-in stores only the provider and its subject ID, so the email stays empty; the user fills in the other profile fields (US-02). The email is returned only to its owner (`UserProfile`), not in `PublicProfile`. Account deletion is not built. The design is that personal fields are anonymized, while ledger entries and audit logs keep only the user ID so the token history stays consistent.
