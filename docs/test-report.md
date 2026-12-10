# Sprint 3 – MVP Test Report

## 1. General Information

- Project: Token-Based Peer-to-Peer Learning Platform
- Team: Team 6
- Sprint: Sprint 3
- QA Engineer: Berat Nur Yücesoy
- Report date: December 10, 2026
- Branch: develop
- Reference CI run: #85
- Related issues: #155, #181
- Test strategy: [Test Strategy](test-strategy.md)

## 2. Test Results

| Test Type | Total | Passed | Failed |
| --- | ---: | ---: | ---: |
| Backend unit tests | 170 | 170 | 0 |
| Frontend unit tests | 61 | 61 | 0 |
| API E2E tests | 15 | 15 | 0 |
| Total | 246 | 246 | 0 |

All 246 automated tests passed in the reference CI run.

## 3. Code Coverage

The minimum required coverage is 50% for both API and Web.

| Metric | API | Web |
| --- | ---: | ---: |
| Lines | 97.56% | 92.39% |
| Statements | 97.44% | 89.01% |
| Functions | 94.54% | 91.00% |
| Branches | 92.63% | 80.07% |

Both applications meet the minimum coverage requirements.

## 4. MVP Acceptance Test Review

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

## 5. Error and Edge Case Verification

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

## 6. CI and Docker Verification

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

## 7. QA Findings and Improvements

| Pull Request | QA Finding | Status |
| --- | --- | --- |
| #183 | Google client ID validation | Resolved |
| #188 | Missing pricing API and inactive listing tests | Addressed in #190 |
| #174 | Restore order and service recovery risks | Fix reported by owner |
| #175 | Missing Quality Gate conditions | Fix reported by owner |
| #193 | Unstable Docker outbound connectivity check | Resolved |
| #194 | Missing date-range filtering | Reported, pending |

## 8. Known Limitations

- TC-18: Date parameters are validated, but date-range filtering requires further verification and correction.
- TC-31: Database transaction rollback cannot be fully verified until PostgreSQL persistence is implemented.
- Real Google and GitHub sign-in should be verified during the live demonstration.
- Frontend unit tests use mocked API responses and do not replace full browser E2E tests.

## 9. Conclusion

All automated tests in the reference CI run passed, and both API and Web coverage exceed the required 50% threshold.

The MVP acceptance review identified remaining limitations that must be tracked before final acceptance. This report should be updated with the latest CI results after the remaining corrections are merged.

Final acceptance is pending the remaining verification activities.
