# Browser tests for lesson bookings

Each test opens two browser sessions, one for the educator and one for the pupil.
The educator publishes a lesson for 5 tokens. The pupil searches for it and
requests a booking. The first test checks that confirmation leaves 5 tokens
available and 5 on hold. The second checks that cancellation returns the balance
to 10 and adds one refund for the same booking.

## In CI

The **Browser E2E – booking and wallet** job in the CI workflow runs the same
commands on every pull request. The JUnit report and the failure screenshots
are in the `test-results-browser-e2e` artifact, and the test cases are in the
**Browser E2E test report** of the run summary. After the tests the job runs
`scripts/recovery-check.sh` against the same stack (see
[operations.md](../docs/operations.md#5-recovery)) and the
[PostgreSQL integration tests](../integration/README.md#in-ci).

In CI a failed browser test runs once more. If it passes the second time, the
log lists it as flaky and the job continues.

## Run locally

Use Node.js 24, npm and Docker Compose 2.24.4 or later. Run these commands
from the repository root with a local Docker engine.

```sh
npm ci --prefix e2e
cd e2e
npx playwright install chromium
cd ..
docker compose -p tlp-e2e --env-file .env.example -f docker-compose.yml -f e2e/compose.test.yml up -d --build --wait
npm test --prefix e2e
```

The test stack uses its own volumes and serves the site at
`https://127.0.0.1:8443`. The API uses the existing test provider for sign-in.
This checks the login flow without contacting Google. The browser sends real
requests to the application. The test uses the booking ID if the lookup form
is present. Check the booking page again when #217 and #237 are merged.

Playwright writes the JUnit report to `e2e/reports/browser.xml` and saves
screenshots of failures under `e2e/reports/results/`. For an existing Chrome
installation, set `E2E_BROWSER_CHANNEL=chrome` instead of downloading Chromium.

Stop the test stack when you finish.

```sh
docker compose -p tlp-e2e --env-file .env.example -f docker-compose.yml -f e2e/compose.test.yml down
```
