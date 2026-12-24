# Final SonarQube and Technical-Debt Report

- **Team:** Team 6 – Token-Based Peer-to-Peer Learning Platform (SENG 321)
- **Prepared by:** Orkun Aydın Alper (`Orkun174`), DevOps Engineer
- **Deliverable:** Final D3 ([#210](https://github.com/Orkun174/token-learning-platform/issues/210), [#224](https://github.com/Orkun174/token-learning-platform/issues/224))
- **Analyzed version:** `develop`, commit `75514bc`, December 22, 2026
- **Analysis run:** [SonarQube workflow run](https://github.com/Orkun174/token-learning-platform/actions/runs/51131591924); the full report is in its summary and in the `sonarqube-report` artifact

## 1. Result

The quality gate passed and there are no open issues. The Sprint 3 column is the release commit `d263a1e` of December 10 ([run](https://github.com/Orkun174/token-learning-platform/actions/runs/48622715552)).

| Measure | Sprint 3 | Final |
| --- | ---: | ---: |
| Lines of code | 2,620 | 7,028 |
| Bugs | 0 | 0 |
| Vulnerabilities | 0 | 0 |
| Security hotspots | 0 | 0 |
| Code smells | 0 | 0 |
| Test coverage | 92.7% | 83.6% |
| Duplicated lines | 0.0% | 0.0% |
| Technical debt | 0 min | 0 min |
| Reliability, security and maintainability ratings | A, A, A | A, A, A |

The code is 2.7 times larger than in Sprint 3 and coverage is 9.1 points lower. It is still well above the 50% limit. The figure counts the unit tests only. The browser tests and the PostgreSQL tests in the [test report](test-report.md) run the database code too, but they do not add to it.

## 2. How the analysis runs

The [SonarQube workflow](https://github.com/Orkun174/token-learning-platform/blob/develop/.github/workflows/sonarqube.yml) starts a temporary SonarQube Community server in GitHub Actions, runs the unit tests with coverage and scans `backend/src` and `web/src`. It runs on every push to `develop` and `main`. The generated Prisma client is excluded.

The default SonarQube gate checks new code only. The server is new in every run, so we use our own gate for all the code. The run fails if one of these conditions is not met:

| Condition | Limit | Final value |
| --- | --- | ---: |
| Reliability, security and maintainability ratings | A | A |
| Coverage | at least 50% | 83.6% |
| Duplicated lines | at most 3% | 0.0% |

The last two open issues were slow regular expressions. They were removed before the code freeze ([#286](https://github.com/Orkun174/token-learning-platform/pull/286)).

## 3. Remaining technical debt

SonarQube reads our own source code. It does not check the npm packages or the design decisions, so we list those here.

| Item | Effect | Why it remains |
| --- | --- | --- |
| `npm audit` reports 4 high-severity entries in the API: `prisma`, `@prisma/config`, `effect` ([advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)) and `mysql2` ([advisory](https://github.com/advisories/GHSA-f763-mv98-7rv9)) | Low for this product. All four belong to the Prisma command-line tool, which applies the migrations when the `api` container starts. The application code does not import `effect` or `mysql2`, and the database is PostgreSQL. | The fix is Prisma 8, a major version. The `mysql2` advisory is from December 21, three days before the code freeze. |
| `npm audit` reports 19 moderate entries in the API development tools (Jest and the NestJS CLI) | None in production. The Docker image is built without development packages. | Part of the fix needs NestJS CLI 12, a major version. |
| NestJS 12 and TypeScript 7 | The API stays on NestJS 11 and TypeScript 5.9. | Both updates failed CI and were postponed ([#277](https://github.com/Orkun174/token-learning-platform/pull/277), [#278](https://github.com/Orkun174/token-learning-platform/pull/278)). |
| Overlapping bookings | Two requests for the same educator at overlapping times can both be accepted if they arrive at the same moment. | The database blocks equal start times only. See the [known limitations](product-backlog.md#known-limitations). |
| API without a database | If `DATABASE_URL` is missing, the API logs a warning and keeps the data in memory. | The unit tests use this mode. Docker Compose always sets the variable. |
| Unused email settings | `EMAIL_PROVIDER` and `SMTP_URL` are passed to the containers, but no code reads them. | They are prepared for email notifications (US-16), which are out of scope. |

`npm audit` was run on December 24, 2026 with the lock files of the analyzed commit. The web application and the browser tests have no reported vulnerabilities.

After the submission we would start with Prisma 8, then move the NestJS packages to version 12 together, and then add a database rule against overlapping bookings.

## 4. Release commit

The same workflow runs on `main` when the release is merged. The GitHub release links to that run.
