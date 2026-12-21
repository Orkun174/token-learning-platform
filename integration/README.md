# PostgreSQL integration tests

Refs #220 and #200 (TC-31). The test suite uses HTTP requests to the real API
and SQL queries against PostgreSQL. Only the OAuth provider uses the existing
test stub. The wallet, booking and database are not mocked.

## Status

The suite was run on December 21, 2026 using the merged PostgreSQL stores
from #214 and `develop` commit `ea0d043`. All seven tests passed against the
private Docker Compose stack with PostgreSQL 16 and Node.js 24.

The first run passed six tests. DB-05 failed with a connection reset just
after the API restart. The test now closes each HTTP connection and waits
for the API to be reachable from the host before checking persistence.
The second run passed all seven tests (22.30 seconds, excluding stack setup).

| Test | Expected result | Current result |
| --- | --- | --- |
| DB-01 | One welcome grant, saved user, searchable lesson and pending booking | Pass |
| DB-02 | Confirmation holds 5 tokens; cancellation refunds them exactly once | Pass |
| DB-03 | Pending booking cancellation adds no escrow transaction | Pass |
| DB-04 | Expired dispute window causes completion and payment exactly once | Pass |
| DB-05 | Login, listing, booking and wallet data survive API restart | Pass |
| TC-31 (ledger write) | Forced database failure leaves booking and ledger unchanged | Pass |
| TC-31 (booking update) | Forced database failure leaves booking and ledger unchanged | Pass |

## In CI

The **Browser E2E – booking and wallet** job in the CI workflow runs the same
commands on every pull request, after the browser tests. A failing test fails
that required check. The JUnit report is in the `test-results-integration`
artifact, and the test cases are in the **PostgreSQL integration test report**
of the run summary.

## Run locally

Use Node.js 24 and Docker Compose. Run the following commands from the
repository root with Docker Desktop or another local Docker engine running.
Port 8300 must be free.

```sh
docker compose -p tlp-db-integration --env-file .env.example -f docker-compose.yml -f integration/compose.test.yml up -d --build --wait --wait-timeout 180 db api worker
node -e "require('node:fs').mkdirSync('integration/reports', {recursive:true})"
node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=integration/reports/postgres.xml integration/postgres.test.mjs
```

The test runner needs Docker on `PATH` because it calls `psql` inside the test
database container. It runs tests in order. Use a fresh or private test stack;
do not share it between concurrent test runs.

If a test fails, keep the JUnit report and inspect the logs before stopping the
test stack. Record the actual failure in the test report; do not mark it as passed.

```sh
docker compose -p tlp-db-integration --env-file .env.example -f docker-compose.yml -f integration/compose.test.yml logs --no-color api worker db
```

Stop and remove **only the private test project**, including its test data,
when the run is finished. Never use this command on the normal demo project.

```sh
docker compose -p tlp-db-integration --env-file .env.example -f docker-compose.yml -f integration/compose.test.yml down -v
```

## Database checks

Each test creates unique users and lessons through the API. SQL reads check
that the rows are really stored, that the ledger has the expected signed entries,
that each transaction balances to zero, and that repeated actions do not create
duplicate entries. The tests also compare the API balances with the SQL totals.

For completion, only the test booking's timestamps are moved into the past.
The real scheduler must change the booking status and pay the educator.

For TC-31, two separate tests create a temporary, deferred PostgreSQL trigger
on a single test booking. The trigger forces a database error at commit, either
when writing the escrow transaction or when updating the booking. A sequence
confirms that the trigger ran even though the database transaction rolled back.
The test checks the booking, wallet and ledger before and after the failure.
It then removes the trigger and retries the same confirmation successfully.
These triggers belong only in the disposable `tlp_qa` database, never in a
shared or production database. No application migration is changed.

## Expected wallet values

| Booking status | Pupil available | Pupil held | Educator available | Booking ledger |
| --- | ---: | ---: | ---: | --- |
| Pending | 10 | 0 | 10 | None |
| Confirmed | 5 | 5 | 10 | ESCROW_HOLD |
| Cancelled after confirmation | 10 | 0 | 10 | ESCROW_HOLD, ESCROW_REFUND |
| Completed | 5 | 0 | 15 | ESCROW_HOLD, ESCROW_RELEASE |
| Confirmation failed (TC-31) | 10 | 0 | 10 | None |

## Final step

- Include the verified results in the final test report (#223), including TC-31.
