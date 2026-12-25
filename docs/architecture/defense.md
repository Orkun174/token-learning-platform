# Architecture Defense

**Project:** Token-Based Peer-to-Peer Learning Platform
**Stage:** Final – live demonstration and architectural defense
**Owner:** Arda Eyce (Architect)
**GitHub issues:** #228 (presentation and rehearsals), part of #211

This is the architecture part of the final presentation and the list of questions the jury is likely to ask, with short answers that match the code on `develop`. The demo itself is in [demo-scenario.md](../demo-scenario.md).

## 1. Architecture talk (about 4 minutes)

| # | Show | Say |
|---|---|---|
| 1 | [C4 context](images/c4-context.png) | Pupils, educators and administrators use one web application. The platform depends on two outside services: GitHub for sign-in and Jitsi Meet for the lesson video. The platform never handles video and never stores a password. |
| 2 | [C4 containers](images/c4-container.png) | Nginx serves the React application and forwards `/api` to the NestJS API. A worker process from the same code completes lessons on a schedule. PostgreSQL is the only database. `docker compose up -d` starts all of it. |
| 3 | [C4 components](images/c4-component.png) | One module per business area. Only Wallet and Ledger writes token movements, and modules use each other only through services (ADR-01). |
| 4 | [ER diagram](images/er-diagram.png) and [data-model.md §2.2](data-model.md#22-how-balances-are-computed) | Balances are not stored. Every token movement is a transaction whose entries add up to zero, and a balance is the sum of the entries (ADR-04). |
| 5 | [Booking sequence](images/sequence-booking-escrow.png) | Confirming a booking locks the booking row and writes the escrow hold in the same database transaction. If anything fails, neither the status nor the tokens change. |
| 6 | Section 2 below | Three decisions and what they cost us. |

## 2. Main decisions and their trade-offs

| Decision | Why | What it costs |
|---|---|---|
| Modular monolith, not microservices (ADR-01) | Booking, escrow and the ledger must change in one transaction; six people and one semester | All modules are deployed and scaled together; module boundaries are kept by review, not by the network |
| Double-entry ledger with computed balances (ADR-04) | Tokens can never be created or lost, and every balance can be rebuilt from history | Each movement writes more rows, and a balance is a sum (indexed by wallet and account) |
| Business rules also in PostgreSQL (ADR-03) | Triggers check at commit that every transaction adds up to zero and no user balance is negative; the ledger and audit log reject `UPDATE` and `DELETE` | Part of the logic is in SQL, which needs its own tests (21 migration tests) |
| Separate worker process (ADR-05) | More API containers never run the payment job twice | One more container to run |
| Adapters with stubs (ADR-06) | Development, CI and the demo work without accounts or keys | A stub can hide an integration problem, so the real GitHub sign-in was tested on the demo computer |
| Repositories with a shared unit of work (ADR-10) | Business rules do not depend on Prisma, and unit tests need no database | The transaction is not visible in method signatures |

## 3. Likely questions

The person in brackets answers first; anyone can add to it.

### Architecture and data (Architect)

**Why not microservices?**
Confirming a booking changes the booking and the ledger together. Across services this needs a saga and compensation, which is a lot of risk for a small team. Inside one application it is one database transaction. The modules are separated, so one could be moved out later.

**What happens if two requests spend the same tokens at the same time?**
Before a ledger entry is written, its wallet row is locked with `SELECT … FOR UPDATE`, so the second request waits. At commit a deferred trigger checks again that no user balance is negative and rolls the transaction back otherwise. Even a bug in the application cannot make a balance negative.

**Why is the balance not a column?**
A stored balance can drift away from the history. The sum of the entries is the only truth, and an index on wallet and account keeps it fast for our data size.

**Can an administrator change a balance?**
No. The ledger rejects `UPDATE` and `DELETE`. A dispute decision writes a new escrow release or refund, and the decision goes into the append-only audit log.

**A dispute and the automatic payment arrive at the same moment. What happens?**
Both lock the booking row first. The one that waits reads the status again after the lock. If the dispute won, the status is `DISPUTED` and the job does not pay. The unique ledger key `release:{bookingId}` also stops a second payment.

**Why is the time window configurable?**
The rule is 24 hours after the lesson (BR-08). `DISPUTE_WINDOW_HOURS` changes it without a code change, so the demo can show the payment within minutes.

**How do you know the diagrams match the code?**
They were updated with each final change (#226), and the C4 model lists the parts that were designed but not built (c4-model.md §3.3).

### Security (Architect, DevOps engineer)

**Where are passwords stored?**
Nowhere. The user signs in on GitHub's page. The API exchanges the one-time code with the client secret, which stays on the server, and stores only the GitHub account ID.

**How is the GitHub sign-in protected against forged requests?**
A random `state` is kept in an `HttpOnly` cookie for 10 minutes and must come back from GitHub unchanged. A code works only once.

**Why is the session in `localStorage`?**
So a page reload does not sign the user out (ADR-11). The risk is that an injected script could read it; React escapes user text and the token expires after `JWT_TTL_MINUTES`. A refresh token in an `HttpOnly` cookie is the next step.

**Who is an administrator?**
The accounts in `ADMIN_IDENTITIES` get the `ADMIN` role when they sign in. The setting is outside the database, so an administrator exists again after a reset.

**Can the database be reached from outside?**
No. It is only on an internal Docker network with no published port. Only Nginx publishes ports.

### Quality and operations (QA engineer, DevOps engineer)

**How is it tested?**
Unit and API tests (Jest), browser tests (Playwright), PostgreSQL integration tests and migration tests, all in CI on every pull request. The [final test report](../test-report.md) has the numbers and the coverage.

**What does SonarQube say?**
The last analysis had no open issue. The report is in the SonarQube workflow summary (#224).

**What happens after a crash?**
The recovery check takes a backup, empties the tables, restores them, stops the API and recreates the database container. Bookings and balances must be the same after each step ([operations.md](../operations.md)).

**What if GitHub is unavailable during the demo?**
The demo mode uses the sign-in stub and demo accounts (`docker-compose.demo.yml`).

### Scope (Product Owner)

**What is not built?**
Emails (US-16), free content and its rewards (US-18, US-19), reports and an audit log screen (US-21), the messaging screen (US-20 has the API) and a Google sign-in page. They are in the backlog's future work.

**Known limitations?**
One time zone for the weekly availability, and two bookings of one educator with overlapping but different start times can both pass in a rare race. An exclusion constraint in PostgreSQL would close it.

**What would you change with more time?**
Store the data in PostgreSQL from the first sprint instead of starting in memory, and add a refresh token instead of keeping the session in `localStorage`.
