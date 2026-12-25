# Operations Runbook

How to start, check, back up, restore and recover the Token Learning Platform. It covers the rubric evidence for *deployment, data handling, and recovery* and NFR-19 to NFR-21. The containers, ports and variables are described in [deployment.md](architecture/deployment.md).

All commands run from the repository root. On Windows, use Git Bash for the scripts.

## 1. Start and stop

| Task | Command |
|---|---|
| First start (one command, NFR-20) | `cp .env.example .env` then `docker compose up -d` |
| Start with the email inbox | `docker compose --profile dev up -d` (Mailpit on <http://localhost:8025>) |
| Start a published release without building | Set `API_IMAGE` and `WEB_IMAGE` in `.env` to the `ghcr.io/...:v1.0` images, then `docker compose up -d --no-build` |
| Stop, keep the data | `docker compose down` |
| Stop and delete all data | `docker compose down -v` |

The application is served on <https://localhost>. Without a mounted certificate the browser shows a warning for the self-signed one; accept it for local use.

## 2. Check the system

| Check | Command | Expected |
|---|---|---|
| Container state | `docker compose ps` | `db`, `api` and `web` are `healthy`; `worker` is `running` |
| API health | `curl -k https://localhost/api/health` | `{"status":"ok",...}` |
| Logs of one service | `docker compose logs -f api` | No repeated errors |

## 3. Data handling

- **Database:** PostgreSQL 16 in the `db` container. Its files are in the `pgdata` volume, so the data survives `docker compose down`, container rebuilds and updates.
- **Uploaded files:** the `uploads` volume, mounted at `/app/uploads` in the `api` container.
- **Network:** `db`, `api` and `worker` are on an internal network. Only `web` publishes ports 80 and 443 (NFR-04, NFR-06).
- **Configuration:** every setting is in `.env`. No source code changes are needed between a laptop and the demo server (NFR-21).

## 4. Backup and restore

```bash
scripts/backup.sh                       # writes backups/<timestamp>/db.dump and uploads.tar.gz
scripts/restore.sh backups/<timestamp>  # replaces the current data with that backup
```

- `backup.sh` runs while the system is up. It uses `pg_dump` in custom format and a `tar` of the `uploads` volume.
- `restore.sh` first stops `api` and `worker`, so no request sees half-restored data. It then restores the files and the database (`pg_restore --clean --single-transaction`), and starts both services again once they are healthy.
- If the database restore fails, the transaction is rolled back and the database keeps its previous content. `api` and `worker` are started again in every case, so a failed restore never leaves the platform down.
- `backups/` is not committed. Copy it off the host to keep a backup safe.

## 5. Recovery

| Failure | What happens | How to check it |
|---|---|---|
| The API or the worker crashes | `restart: unless-stopped` starts it again; `web` keeps serving the application | `docker compose exec api kill 1`, then `docker compose ps` shows `api` healthy again |
| The database container is removed or recreated | The `pgdata` volume keeps the data | `docker compose up -d --force-recreate db` |
| Data is deleted or corrupted | Restore the last backup | `scripts/restore.sh backups/<timestamp>` |
| The host restarts | Docker starts every service again in dependency order | `docker compose ps` after the reboot |

`scripts/recovery-check.sh` runs the first three scenarios on a running system with real bookings and ledger entries:

1. If the API accepts stub sign-in (`AUTH_PROVIDER_MODE=stub`), an educator publishes a lesson and a pupil books it, and the confirmation holds 5 of the pupil's 10 welcome tokens in escrow. Otherwise the script uses the data already in the database, which must contain at least one booking.
2. It records every booking with its status and the balance of every wallet account, backs up, empties all application tables, restores the backup, and checks that the bookings, the balances and an uploaded file are back.
3. It crashes the API and, once Docker has restarted it, checks the data again, and the pupil's balance and booking through the API.
4. It recreates the database container and checks the data once more.

Each step prints `OK` or stops with `FAILED` and the difference. The backup is written to `backups/recovery-check-<time>/` and deleted only when every check has passed. If a step fails, for example the restore after the tables were emptied, the backup is kept and the script prints the `scripts/restore.sh` command that puts the data back. CI runs it on every pull request in the **Browser E2E – booking and wallet** job, after the browser tests, against the test stack of [e2e/README.md](../e2e/README.md). The data from step 1 stays in the database.

To show it in the demo, run it after the main scenario, when the database holds the demo bookings:

```sh
scripts/recovery-check.sh
```

The script reaches the API at `https://localhost:${HTTPS_PORT:-443}/api`; set `API_URL` if it runs elsewhere.

With the short demo settings of [demo-scenario.md](demo-scenario.md) (`DISPUTE_WINDOW_HOURS=0.05`), the worker can complete a booking while the script runs. The comparison then reports the new `COMPLETED` status and the payment as a difference, which is not data loss. Run the check when no demo lesson is about to end, or after step 12 has happened.

## 6. Sign-in

### GitHub OAuth App

One person registers the application on GitHub and keeps its secret:

1. Open **Settings > Developer settings > OAuth Apps > New OAuth App** on GitHub.
2. Set the homepage URL to `https://localhost` and the redirect URI to `https://localhost/auth/callback`. Leave wildcard matching and the device flow off.
3. Put the client ID and a new client secret in `.env` as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Do not commit `.env` or send the secret in a chat.
4. Run `docker compose up -d` again, so the `api` container gets the new values.

### Demo mode

The demo mode needs no OAuth App and no internet sign-in. It is for the live demo and for trying the product:

```sh
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
```

The sign-in page then shows **Demo Pupil**, **Demo Educator** and **Demo Admin**. Every sign-in token is accepted in this mode, so the web ports are published on this computer only. The data is in the same `pgdata` volume as in the normal start. `docker compose up -d` returns to the normal start, which rejects the demo accounts.
