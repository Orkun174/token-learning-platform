# Deployment

**Project:** Token-Based Peer-to-Peer Learning Platform
**Sprint:** 2 – Requirements and Architecture (updated in Sprint 3 to match the Compose set-up, #157, and in the final stage, #226)
**Owner:** Arda Eyce (Architect)
**GitHub issue:** #98 (UML deployment diagram), part of #93

The whole platform runs on one Docker host with Docker Compose. The same Compose file is used on a developer laptop and on the demo server; only the environment variables change (NFR-19, NFR-20, NFR-21). The set-up below matches `docker-compose.yml`, `backend/Dockerfile` and `web/Dockerfile`.

## 1. Deployment diagram

```mermaid
flowchart TB
    browser["<b>User device</b><br/>[Web browser]<br/>Runs the React web application"]

    subgraph host ["Docker host [Linux VM or developer laptop, Docker Engine 24+, Docker Compose v2]"]
        subgraph edge ["Network: edge"]
            web["<b>web</b><br/>[Container: nginx:1.29-alpine]<br/>Built web application files,<br/>TLS certificate, reverse proxy<br/>Ports 443 and 80 published"]
        end
        subgraph both ["Networks: internal and edge (no published ports, outbound access only)"]
            api["<b>api</b><br/>[Container: node:24-alpine]<br/>NestJS API, port 3000<br/>Runs database migrations on start"]
            worker["<b>worker</b><br/>[Container: node:24-alpine]<br/>Same image as api,<br/>runs the lesson completion job"]
            mail["<b>mailpit</b><br/>[Container: axllent/mailpit]<br/>Email inbox for US-16,<br/>development profile only, not used yet"]
        end
        subgraph internal ["Network: internal only (no route in or out)"]
            db[("<b>db</b><br/>[Container: postgres:16-alpine]<br/>Port 5432")]
        end
        pgdata[("Volume: pgdata")]
        uploads[("Volume: uploads<br/>for US-18, empty")]
    end

    oauth["<b>Google / GitHub OAuth</b><br/>[External]"]
    video["<b>Jitsi Meet</b><br/>[External, meet.jit.si]"]

    browser -- "HTTPS 443" --> web
    web -- "HTTP 3000, /api/*" --> api
    api -- "TCP 5432" --> db
    worker -- "TCP 5432" --> db
    db --- pgdata
    api --- uploads
    api -- "HTTPS" --> oauth
    browser -- "HTTPS, lesson video room" --> video
    browser -- "HTTPS, GitHub sign-in page" --> oauth

    classDef svc fill:#438dd5,stroke:#2e6295,color:#ffffff
    classDef stub fill:#85bbf0,stroke:#5d82a8,color:#000000
    classDef external fill:#999999,stroke:#6b6b6b,color:#ffffff
    classDef device fill:#08427b,stroke:#052e56,color:#ffffff
    class web,api,worker,db svc
    class mail stub
    class oauth,video external
    class browser device
```

## 2. Deployment nodes

| Service | Image | Ports | Volumes | Restart and health |
|---|---|---|---|---|
| `web` | `nginx:1.29-alpine` with the built web application copied in | 443 and 80 published; 80 redirects to 443 | TLS certificate mounted read-only | `restart: unless-stopped`; starts after `api` is healthy |
| `api` | Project image built from `backend/Dockerfile` on `node:24-alpine` | 3000, internal only | `uploads` mounted at `/app/uploads` | Health check `GET /api/health`; waits for a healthy `db` |
| `worker` | Same image as `api`, command `node dist/worker.js` | None | None | `restart: unless-stopped`; waits for a healthy `db` and `api`, so the migrations are applied first |
| `db` | `postgres:16-alpine` | 5432, internal only | `pgdata` mounted at `/var/lib/postgresql/data` | Health check `pg_isready` |
| `mailpit` | `axllent/mailpit` | 8025 (web inbox) on localhost only | None | Only in the `dev` Compose profile |

The images come from the Docker Official Images mirror on Amazon ECR Public (`public.ecr.aws/docker/library`), except `mailpit`. The `uploads` volume and `mailpit` are prepared for free content (US-18) and emails (US-16), which are outside the final scope, so nothing writes to them.

Only the `web` service publishes ports (`mailpit` publishes its inbox on localhost only, in the `dev` profile). The `internal` network has no route out of the host. `db` is only on this network, so it can neither be reached from outside nor reach the internet (NFR-04, NFR-06). `api` and `worker` also join `edge` because `api` calls Google and GitHub to verify sign-in tokens, and emails would need the SMTP server; they publish no ports, so they still cannot be reached from outside.

## 3. Configuration

All settings come from an `.env` file read by Docker Compose; no source code changes are needed to move between environments (NFR-21). A committed `.env.example` lists every variable without secret values.

| Variable | Used by | Example | Purpose |
|---|---|---|---|
| `DATABASE_URL` | api, worker | `postgresql://app:***@db:5432/tokens` | Database connection. Users, listings, bookings, the ledger, disputes, ratings, messages and the audit log are stored here (#214). Without it, as in `npm run start:dev` with no database, the data is kept in memory and lost on restart |
| `JWT_SECRET` | api | (secret) | Signs the access tokens |
| `JWT_TTL_MINUTES` | api | `60` | Lifetime of an access token |
| `GOOGLE_CLIENT_ID` | api | (from the provider) | OAuth sign-in; Google tokens issued to other applications are rejected. In production `GOOGLE_CLIENT_ID` is required for Google sign-in: without it Google sign-in is turned off (503) and GitHub sign-in still works |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | api | (from the GitHub OAuth App) | Turn on the GitHub sign-in page (#218). Without both, or in stub mode, it is off and `POST /auth/login` still works. The secret is used only by the API |
| `ADMIN_IDENTITIES` | api | `github:12345,google:1098765432` | Accounts that get the ADMIN role when they sign in, as comma-separated `provider:id` entries. The id is the GitHub numeric user id (shown by `https://api.github.com/users/<login>`) or the Google `sub`. The role is given at sign-in, so an administrator exists again after the database is reset; an invalid entry stops the API at start-up. With `AUTH_PROVIDER_MODE=stub` the token `demo-admin` also signs in as an administrator |
| `AUTH_PROVIDER_MODE` | api | `oauth` or `stub` | `oauth` checks sign-in tokens with Google and GitHub (always used in production); `stub` accepts any token except `invalid…`/`expired…` for local runs and tests (default outside production) |
| `VIDEO_PROVIDER` | api | `jitsi` or `stub` | Chooses the meeting adapter. `jitsi` gives every confirmed booking its own room on meet.jit.si; no API key is needed, but the person who opens the room first signs in there with Google, GitHub or Facebook. `stub` (default when unset) returns an address that does not open, for tests and offline work |
| `EMAIL_PROVIDER` | api, worker | `stub` or `smtp` | Chooses the email adapter. Not read yet (US-16) |
| `SMTP_URL` | api, worker | `smtp://mailpit:1025` | Email server. Not read yet (US-16) |
| `WELCOME_GRANT_TOKENS` | api | `10` | Welcome balance (FR-06). Not read yet: the API always grants 10 tokens |
| `DISPUTE_WINDOW_HOURS` | api, worker | `24` | Hours after the lesson end until `disputeDeadline` (BR-08). Decimals are allowed, for example `0.05` (3 minutes) for a demo; empty keeps 24 |
| `AUTO_COMPLETE_INTERVAL_SECONDS` | worker | `60` | How often the US-12 job completes lessons whose `disputeDeadline` has passed and releases the escrow; `0` turns it off. It runs in `worker` when `DATABASE_URL` is set, and in `api` only when the data is kept in memory |
| `REPEAT_LESSON_LIMIT` | api | `3` | Lessons a pupil can book with the same educator within the window (BR-12) |
| `REPEAT_LESSON_WINDOW_DAYS` | api | `30` | Length of the repeat-lesson window in days (BR-12) |
| `AVAILABILITY_TIME_ZONE` | api | `Europe/Istanbul` | The one time zone in which weekly availability ("Monday 18:00") is read by the lesson search (#199). An unknown name falls back to `Europe/Istanbul` |
| `PUBLIC_BASE_URL` | api | `https://localhost` | Address of the web application. GitHub returns to `<PUBLIC_BASE_URL>/auth/callback`, which must be the callback URL of the OAuth App |

## 4. Start-up

1. Copy `.env.example` to `.env` and fill in the secrets.
2. Run `docker compose up -d` (add `--profile dev` for the email stub).
3. Compose starts `db` first, then `api` when `db` is healthy, then `worker` and `web` when `api` is healthy.
4. The `api` container applies the database migrations (`prisma migrate deploy`) before it starts listening, so a fresh database is ready without manual steps.

**Demo mode:** `docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build` starts the same services with the stub sign-in and the **Demo Pupil**, **Demo Educator** and **Demo Admin** buttons, for a demo without an OAuth App. Its web ports are published on this computer only ([operations runbook](../operations.md), section 6).

This is the single command required by NFR-20. Backups are taken with `pg_dump` from the `db` container; the `pgdata` and `uploads` volumes keep the data when containers are recreated. The backup, restore and recovery commands are in the [operations runbook](../operations.md).
