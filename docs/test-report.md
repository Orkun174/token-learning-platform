# Final Test Report

## 1. General Information

- Project: Token-Based Peer-to-Peer Learning Platform
- Team: Team 6
- QA Engineer: Berat Nur Yücesoy (`beratycsy`)
- Report date: December 22, 2026
- Branch: `develop`
- Tested commit: `22963c2`
- Reference CI run: [#282](https://github.com/Orkun174/token-learning-platform/actions/runs/51110718871)
- Related issues: #200, #209, #220, #221, #222, #223
- Test strategy: [test-strategy.md](test-strategy.md)
- Final scope: [product-backlog.md](product-backlog.md#7-final-scope)

This report records the automated results for the tested version, including the
final web changes and PostgreSQL persistence. The earlier Sprint 3 results are
kept at the end for comparison.

## 2. Automated Test Results

| Test type | Total | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| API unit tests (Jest) | 347 | 347 | 0 | 0 |
| Web unit tests (Vitest) | 82 | 82 | 0 | 0 |
| API E2E (in-memory) | 37 | 31 | 0 | 6 |
| API E2E (PostgreSQL) | 37 | 37 | 0 | 0 |
| PostgreSQL integration tests | 7 | 7 | 0 | 0 |
| Browser E2E (Playwright) | 2 | 2 | 0 | 0 |
| **Total executions** | **512** | **506** | **0** | **6** |

The six skipped cases require PostgreSQL and passed in the PostgreSQL API E2E
run. The totals count test executions, not unique test cases, because the API
E2E suite runs with both storage modes. Both browser tests passed without a retry.

## 3. Code Coverage

| Metric | API | Web |
| --- | ---: | ---: |
| Statements | 86.83% | 87.22% |
| Branches | 79.94% | 77.22% |
| Functions | 73.68% | 86.09% |
| Lines | 86.64% | 89.58% |

Both applications passed the 50% coverage gate. The final code includes more
features than the Sprint 3 MVP. The coverage percentages are lower, but still
above the required threshold.

## 4. Browser End-to-End Tests (#221)

The tests in [e2e/](../e2e/README.md) use Chromium and the Docker Compose test
stack. They use separate educator and pupil sessions, stub authentication, and
the real API and database.

| Scenario | Expected result | Result |
| --- | --- | --- |
| Sign-in, publishing, search, booking and confirmation | Pupil has 5 available and 5 held tokens; one escrow hold | Pass |
| Cancellation of confirmed booking | Pupil has 10 available and 0 held tokens; one refund | Pass |

The browser suite was added in #251 and runs in CI through #255. The frontend
stub build was enabled in #288 so the tests can still sign in after the real
OAuth interface changes in #289.

## 5. PostgreSQL Integration Tests (#220, #200)

The seven tests in [integration/](../integration/README.md) use a real
PostgreSQL database and check API responses, stored rows, balances and ledger
entries. They run in CI through #283.

| Test | Verification | Result |
| --- | --- | --- |
| DB-01 | Welcome grant once; user, listing and booking are saved | Pass |
| DB-02 | Confirmation holds tokens once; cancellation refunds once | Pass |
| DB-03 | Pending booking cancellation writes no escrow entries | Pass |
| DB-04 | Scheduler completes the lesson and pays the educator once | Pass |
| DB-05 | Data survives API restart | Pass |
| TC-31 (ledger write) | Forced ledger error rolls back the confirmation | Pass |
| TC-31 (booking update) | Forced booking error rolls back the confirmation | Pass |

## 6. Final Acceptance Test Follow-ups

| Case | Sprint 3 status | Final verification | Result |
| --- | --- | --- | --- |
| TC-18 | Partially verified | Date filtering returns only available educators in both API E2E storage modes (#199). | Pass |
| TC-31 | Not fully verified | Two PostgreSQL rollback tests force a database failure during confirmation (#265). | Pass |

For TC-31, a temporary deferred database trigger causes a failure at commit.
After each failure, the booking remains pending, the pupil has 10 available
and 0 held tokens, the educator has 10 available tokens, and no booking ledger
entry remains. When the trigger is removed, confirmation succeeds. The triggers
are used only in the disposable test database.

These results resolve the two outstanding verification items from Sprint 3.
They do not replace the Product Owner's final acceptance decision (#232).

## 7. CI and Recovery Verification

All four CI jobs passed in the reference run:

- API lint, build, unit tests and both API E2E runs.
- Web lint, build and unit tests.
- Docker Compose build, startup, smoke tests, migrations and demo mode.
- Browser E2E, PostgreSQL integration, backup, restore and crash recovery.

The recovery check verified the saved booking and ledger balances after restoring
the database, and confirmed that the API recovered after a crash.

The [reference CI run](https://github.com/Orkun174/token-learning-platform/actions/runs/51110718871)
contains the published test reports and the following artifacts:

- `coverage-api` and `coverage-web`
- `test-results-api` and `test-results-web`
- `test-results-browser-e2e` and `test-results-integration`

## 8. QA Findings and Known Limitations

No automated test failed in the reference run. The following limitations and
observations remain relevant:

| Item | Status |
| --- | --- |
| Overlapping bookings with different start times under concurrent requests | Known limitation in the final backlog; not covered by the exact-start conflict rule. |
| Availability | Weekly pattern only, with one configured time zone (Europe/Istanbul). |
| Google OAuth | The real Google sign-in page is outside the final version. The browser suite uses stub authentication. |
| GitHub OAuth | Real sign-in was verified manually by Orkun in #218; the automated suite does not contact the live provider. |
| Messaging | Booking messages have an API but no web screen (US-20). |
| Profile skills | Skills and interests are stored in profiles but not used by lesson search. |
| Refresh | Pages do not update automatically after another participant acts; refresh or reopen the page. |
| Jitsi | The first person joining a meeting room must sign in with a provider supported by Jitsi. |
| Email notifications, free content, content rewards and audit-log UI | Out of final scope (US-16, US-18, US-19 and US-21). |
| Browser test stability | CI #247 had one sign-in failure that passed on retry; both tests passed without retry in CI #282. The earlier failure's cause was not confirmed. |

The automated browser tests cover the booking and wallet journey, not every
screen, real video calls or all accessibility and load requirements. The
[stakeholder validation record](stakeholder-validation.md) contains separate
manual feedback and decisions, including the changes made in #296.

The final UI tracking issue #237 was still open when this report was prepared.
The report records the tested commit, not a claim that all project issues are closed.

## 9. Conclusion

The reference CI run passed 506 test executions with no failures. Six
database-only cases were skipped in the in-memory run and passed with PostgreSQL.
Both coverage gates passed, and the previously incomplete TC-18 and TC-31
checks now have passing results.

The results support the final QA deliverable (#209). Final product acceptance
and release remain the responsibility of the Product Owner and the team.

## Appendix A. Sprint 3 MVP Test Report (December 10, 2026)

The following is the historical Sprint 3 report. Its limitations describe the
MVP at that date, not the final version.

### A.1 General Information

- Project: Token-Based Peer-to-Peer Learning Platform
- Team: Team 6
- Sprint: Sprint 3
- QA Engineer: Berat Nur Yücesoy
- Report date: December 10, 2026
- Branch: develop
- Reference CI run: #85
- Related issues: #155, #181
- Test strategy: [Test Strategy](test-strategy.md)

### A.2 Test Results

| Test Type | Total | Passed | Failed |
| --- | ---: | ---: | ---: |
| Backend unit tests | 170 | 170 | 0 |
| Frontend unit tests | 61 | 61 | 0 |
| API E2E tests | 15 | 15 | 0 |
| Total | 246 | 246 | 0 |

All 246 automated tests passed in the reference CI run.

### A.3 Code Coverage

The minimum required coverage is 50% for both API and Web.

| Metric | API | Web |
| --- | ---: | ---: |
| Lines | 97.56% | 92.39% |
| Statements | 97.44% | 89.01% |
| Functions | 94.54% | 91.00% |
| Branches | 92.63% | 80.07% |

Both applications meet the minimum coverage requirements.

### A.4 MVP Acceptance Test Review

| User Story | Test Cases | Review Status |
| --- | --- | --- |
| US-01 – Authentication | TC-01 to TC-04 | Covered |
| US-03 – Welcome Balance | TC-08 to TC-10 | Covered |
| US-04 – Wallet Balance | TC-05 to TC-07 | Covered |
| US-06 – Price Suggestion | TC-11 to TC-13, TC-36 | Covered |
| US-07 – Lesson Creation | TC-14 to TC-17 | Covered |
| US-08 – Lesson Search | TC-18 to TC-21, TC-37 to TC-41 | Partially covered |
| US-09 – Booking Request | TC-22 to TC-27 | Covered |
| US-10 – Booking Confirmation | TC-28 to TC-31 | Partially covered |
| US-12 – Automatic Completion | TC-32 to TC-35 | Covered |

Of the 41 planned acceptance scenarios, 39 have matching automated test coverage and two require further verification.

### A.5 Error and Edge Case Verification

The reviewed automated tests cover:

- HTTP 400 for invalid or missing input.
- HTTP 401 for unauthorized access and invalid tokens.
- HTTP 403 for forbidden booking operations.
- HTTP 409 for booking conflicts and invalid state transitions.
- PRICE_OUT_OF_RANGE for invalid lesson prices.
- Minimum and maximum price boundaries.
- Duplicate welcome grant prevention.
- Duplicate escrow payment and refund prevention.
- Concurrent booking operations.

### A.6 CI and Docker Verification

The reference CI run successfully completed:

- API lint, build and automated tests.
- Web lint, build and automated tests.
- Docker Compose build and smoke tests.

The CI pipeline publishes the following artifacts:

- coverage-api
- coverage-web
- test-results-api
- test-results-web

[GitHub Actions – develop CI](https://github.com/Orkun174/token-learning-platform/actions?query=branch%3Adevelop+workflow%3ACI)

### A.7 QA Findings and Improvements

| Pull Request | QA Finding | Status |
| --- | --- | --- |
| #183 | Google client ID validation | Resolved |
| #188 | Missing pricing API and inactive listing tests | Addressed in #190 |
| #174 | Restore order and service recovery risks | Fix reported by owner |
| #175 | Missing Quality Gate conditions | Fix reported by owner |
| #193 | Unstable Docker outbound connectivity check | Resolved |
| #194 | Missing date-range filtering | Reported, pending |

### A.8 Known Limitations

- TC-18: Date parameters are validated, but date-range filtering requires further verification and correction.
- TC-31: Database transaction rollback cannot be fully verified until PostgreSQL persistence is implemented.
- Real Google and GitHub sign-in should be verified during the live demonstration.
- Frontend unit tests use mocked API responses and do not replace full browser E2E tests.

### A.9 Conclusion

All automated tests in the reference CI run passed, and both API and Web coverage exceed the required 50% threshold.

The MVP acceptance review identified remaining limitations that must be tracked before final acceptance. This report should be updated with the latest CI results after the remaining corrections are merged.

Final acceptance is pending the remaining verification activities.
