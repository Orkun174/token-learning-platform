# Sprint 3 - Test Strategy

## Project Information

- **Project:** Token-Based Peer-to-Peer Learning Platform
- **Team:** Team 6
- **Sprint:** Sprint 3
- **Responsible Role:** QA Engineer
- **Related Issues:** #155, #176, #181
- **Status:** Planned

## 1. Objective

The purpose of this document is to define the testing strategy
for the Sprint 3 MVP and verify that the implemented features
meet the functional and non-functional requirements.

The strategy focuses on automated testing, API correctness,
security, token ledger consistency, and code coverage.

## 2. Scope

Testing covers all nine Must user stories defined in the
[Product Backlog](product-backlog.md).

Should and Could user stories will be tested if they are
implemented during Sprint 3.

The testing scope includes:

- Authentication and authorization.
- Wallet and token ledger operations.
- Lesson pricing, creation, and search.
- Booking and escrow operations.
- Automatic lesson completion.
- Frontend functionality and error handling.

## 3. Testing Tools and Methods

| Testing Method | Tool | Purpose |
| --- | --- | --- |
| Backend unit testing | Jest | Verify business logic |
| API testing | Supertest | Verify endpoints and responses |
| Frontend unit testing | Vitest | Verify frontend functionality |
| Component testing | Testing Library | Verify user interactions |
| Continuous integration | GitHub Actions | Automate quality checks |
| Coverage analysis | Jest and Vitest | Measure test coverage |

Unit tests will use isolated dependencies where appropriate.
API and database integration tests will verify behavior that
cannot be fully validated through isolated unit tests.

## 4. MVP Test Scenarios

All scenarios below are planned tests. Their execution results
will be recorded separately in the Sprint 3 test report.

### 4.1 US-01 - Authentication (#110)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-01 | Valid Google or GitHub token | Session returned |
| TC-02 | Invalid provider token | 401 INVALID_PROVIDER_TOKEN |
| TC-03 | Expired provider token | 401 INVALID_PROVIDER_TOKEN |
| TC-04 | First successful sign-in | User identified as new |

### 4.2 US-04 - Wallet Balance (#111)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-05 | Authenticated balance request | Balance and held tokens returned |
| TC-06 | Request without valid authentication | 401 Unauthorized |
| TC-07 | Balance calculation from ledger | Correct nonnegative balances |

### 4.3 US-03 - Welcome Balance (#112)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-08 | First sign-in | One WELCOME_GRANT entry |
| TC-09 | Repeated sign-in | No additional welcome grant |
| TC-10 | Repeated or concurrent processing | No duplicate grant |

### 4.4 US-06 - Price Suggestion (#113)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-11 | Valid subject and level | Suggested price and limits returned |
| TC-12 | Missing subject | 400 Bad Request |
| TC-13 | Missing level | 400 Bad Request |
| TC-36 | No existing lessons for the selected subject and level | Default suggested price and valid price limits returned |

### 4.5 US-07 - Lesson Creation (#114)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-14 | Price within permitted range | Lesson created with price guidance |
| TC-15 | Price below minimum | 400 PRICE_OUT_OF_RANGE |
| TC-16 | Price above maximum | 400 PRICE_OUT_OF_RANGE |
| TC-17 | Price at allowed boundaries | Lesson created successfully |

### 4.6 US-08 - Lesson Search (#115)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-18 | Valid search filters | Only matching lessons returned |
| TC-19 | No matching lessons | Empty list returned |
| TC-20 | Invalid date input | 400 Bad Request |
| TC-21 | Matching lesson returned | Correct price indicator included |
| TC-37 | Price below 90% of suggested price | BELOW_AVERAGE |
| TC-38 | Price exactly 90% of suggested price | AROUND_AVERAGE |
| TC-39 | Price equal to suggested price | AROUND_AVERAGE |
| TC-40 | Price exactly 110% of suggested price | AROUND_AVERAGE |
| TC-41 | Price above 110% of suggested price | ABOVE_AVERAGE |

The default price and price indicator boundaries will be
verified against the approved business rules and the backend
implementation.

### 4.7 US-09 - Booking Request (#116)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-22 | Valid booking request | Booking created |
| TC-23 | Booking own lesson | 403 SELF_BOOKING_NOT_ALLOWED |
| TC-24 | Unavailable slot | 409 SLOT_UNAVAILABLE |
| TC-25 | Insufficient balance | 409 INSUFFICIENT_TOKENS |
| TC-26 | Booking cost calculation | Cost copied from server-side listing |
| TC-27 | Repeated-lesson limit exceeded | 403 REPEAT_LIMIT_REACHED |

### 4.8 US-10 - Booking Confirmation (#117)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-28 | Confirm pending booking | CONFIRMED and ESCROW_HOLD recorded |
| TC-29 | Confirm non-pending booking | 409 INVALID_STATUS_TRANSITION |
| TC-30 | Concurrent confirmation attempts | No duplicate escrow hold |
| TC-31 | Transaction failure | No partial ledger or status update |

### 4.9 US-12 - Automatic Completion (#118)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| TC-32 | Before dispute deadline | Booking remains uncompleted |
| TC-33 | Eligible booking after deadline | COMPLETED and ESCROW_RELEASE |
| TC-34 | Repeated scheduler execution | No duplicate payment |
| TC-35 | Ineligible booking status | No automatic payment |

## 5. Non-Functional Requirements Verification

Testing will follow the Sprint 2
[NFR document](nfr-quality.md).

| NFR Reference | Verification Method |
| --- | --- |
| NFR-01 to NFR-03 | Performance and load testing |
| NFR-04 to NFR-06 | Authentication and authorization tests |
| NFR-07 and NFR-08 | Transaction integrity and retry tests |
| NFR-09 | Availability monitoring |
| NFR-10 to NFR-12 | Usability and responsive UI testing |
| NFR-13 to NFR-15 | Code review, coverage, and documentation |
| NFR-16 to NFR-18 | Browser and API contract testing |
| NFR-19 to NFR-21 | Deployment and configuration testing |
| NFR-22 | Personal data access and privacy review |

The following quality targets will be monitored:

- API response time: p95 within 500 ms under normal load.
- Concurrent user capacity: at least 100 users.
- Lesson search response time: p95 within 2 seconds.
- Unauthorized operations accepted: zero in defined tests.
- Duplicate ledger effects: zero.
- Automated unit-test coverage: at least 50%.

Requirements that cannot be fully measured during Sprint 3
will be reported as not verified, with an explanation.

## 6. Frontend Testing

Frontend tests will verify the following behaviors as the
corresponding screens become available:

- Successful and unsuccessful authentication.
- Correct display of wallet balances.
- Lesson search filters and empty search results.
- Lesson creation form validation.
- Suggested price and allowed price boundaries.
- Booking request and confirmation interactions.
- Booking cancellation and status filtering.
- Authorization headers and unauthorized responses.
- Clear error messages for failed API requests.
- Network failure handling.

Responsive layout and browser compatibility checks will
supplement automated component tests.

Mock API responses will be used in frontend unit and component
tests. These tests do not replace backend integration tests.

## 7. Coverage and Continuous Integration

The minimum coverage threshold is 50% for both the API
and web applications, measured separately.

The CI pipeline enforces this threshold for all four metrics:

| Coverage Metric | Minimum Threshold |
| --- | --- |
| Lines | 50% |
| Statements | 50% |
| Functions | 50% |
| Branches | 50% |

The CI pipeline will execute lint, build, unit tests, and
the configured API tests.

Coverage reports will be reviewed for each relevant pull
request. Critical business logic must be tested even when
the overall coverage requirement is already satisfied.

A failed test or coverage gate must be investigated before
the affected changes are accepted.

High code coverage alone does not guarantee that all
functional requirements and business rules are satisfied.

## 8. Test Data and Environment

Tests will use controlled and reproducible test data.

- Use isolated test data instead of production records.
- Mock external OAuth services where appropriate.
- Use separate test database environments.
- Control time-dependent scheduler tests.
- Reset test data between independent test cases.
- Avoid storing credentials in test files.

## 9. Responsibilities

| Role | Responsibility |
| --- | --- |
| QA Engineer | Test strategy, verification, and reporting |
| User Story Owners | Implement tests for their own code |
| DevOps Engineer | CI pipeline and coverage reporting |
| Architect | Architecture and API contract compliance |
| Product Owner | Acceptance criteria and MVP validation |
| Scrum Master | Sprint progress and coordination |

The QA Engineer will review test completeness and contribute
additional tests where coverage or acceptance criteria
are insufficient.

## 10. Defect Management

Identified defects will be recorded using GitHub Issues.

Each defect report should include:

- Related user story or requirement.
- Steps to reproduce.
- Expected and actual results.
- Severity and supporting evidence.
- Related pull request or CI run, when available.

Fixed defects will be retested before closure.

## 11. Exit Criteria

The Sprint 3 testing deliverable will be considered complete
when:

- Every implemented MVP module has relevant automated tests.
- Valid inputs, invalid inputs, and edge cases are covered.
- Required automated tests pass successfully.
- API and web coverage reach at least 50% separately for
  lines, statements, functions, and branches.
- Blocking defects are resolved.
- Coverage reports and a passing CI run are linked in
  [the deliverables index](README.md).

## 12. References

- [Product Backlog](product-backlog.md)
- [Software Requirements Specification](srs.md)
- [Non-Functional Requirements](nfr-quality.md)
- [OpenAPI Specification](../openapi.yaml)
- [Deliverables Index](README.md)
- [Test Strategy Review](https://github.com/Orkun174/token-learning-platform/pull/177)
