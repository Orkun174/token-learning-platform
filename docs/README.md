# Deliverables Index

- **Team:** Team 6 – Token-Based Peer-to-Peer Learning Platform (SENG 321)
- **Repository:** <https://github.com/Orkun174/token-learning-platform>
- **Individual contributions:** [CONTRIBUTIONS.md](../CONTRIBUTIONS.md)

## Final Stage (Part of #212)

- **Target Date:** December 25, 2026
- **Tracking Issue:** [#212](https://github.com/Orkun174/token-learning-platform/issues/212)
- **Meetings & Retrospective:** [final-planning.md](meetings/final-planning.md), [final-standups.md](meetings/final-standups.md), [final-retrospective.md](meetings/final-retrospective.md)
- **RACI Matrix:** [team-roles-raci.docx](team-roles-raci.docx)
- **Backlog & Final Scope:** [product-backlog.md](product-backlog.md)
- **Final acceptance sign-off (#232):** [final-acceptance-sign-off.md](final-acceptance-sign-off.md)
- **Final QA report (D2, #209):** [test-report.md](test-report.md), [CI results #282](https://github.com/Orkun174/token-learning-platform/actions/runs/51110718871), [browser E2E tests](../e2e/README.md), [PostgreSQL integration tests](../integration/README.md)
- **SonarQube and technical debt (D3, #210):** [sonarqube-report.md](sonarqube-report.md)
- **Milestone and board:** [Final](https://github.com/Orkun174/token-learning-platform/milestone/3), [Final - Token Learning Platform](https://github.com/users/Orkun174/projects/4)
- **Release:** `v1.0` (planned, [#235](https://github.com/Orkun174/token-learning-platform/issues/235))
- **Run the product:** the demo mode needs no GitHub OAuth App: `cp .env.example .env && docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build`, then open <https://localhost> (see the [operations runbook](operations.md))

| # | Deliverable | Issue | Owner (GitHub) | Artifact |
|---|---|---|---|---|
| D1 | Complete product that starts with one Docker command | #208 | Alperen Vural (alprnvral04), Orkun Aydın Alper (Orkun174) | [backend/](https://github.com/Orkun174/token-learning-platform/tree/develop/backend), [web/](https://github.com/Orkun174/token-learning-platform/tree/develop/web), [docker-compose.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/docker-compose.yml), [operations.md](operations.md) |
| D2 | Automated integration and end-to-end test report | #209 | Berat Nur Yücesoy (beratycsy) | [test-report.md](test-report.md) |
| D3 | SonarQube analysis and technical-debt report | #210 | Orkun Aydın Alper (Orkun174) | [sonarqube-report.md](sonarqube-report.md) |
| D4 | Live demonstration and architectural defense | #211 | Arda Eyce (exaltedo2), Yusuf Enes Perçi (YusufEnes25) | [demo-scenario.md](demo-scenario.md), [architecture/](architecture/README.md) |
| D5 | Backlog, process records and final release | #212 | Yusuf Enes Perçi (YusufEnes25), Azat Onur Yücesoy (ycesonur), Orkun Aydın Alper (Orkun174) | [product-backlog.md](product-backlog.md), [final-standups.md](meetings/final-standups.md), [final-retrospective.md](meetings/final-retrospective.md), [CONTRIBUTIONS.md](../CONTRIBUTIONS.md) |

## Sprint 3 – Minimum Viable Product, CI and Unit Tests

- **Milestone:** [Sprint 3](https://github.com/Orkun174/token-learning-platform/milestone/2) (due December 14, 2026)
- **Board:** [Sprint 3 - Token Learning Platform](https://github.com/users/Orkun174/projects/3)
- **Release:** `sprint-3` (planned, [#163](https://github.com/Orkun174/token-learning-platform/issues/163))
- **CI pipeline:** [CI workflow runs](https://github.com/Orkun174/token-learning-platform/actions/workflows/ci.yml): lint, build, unit tests with a 50% coverage gate, a Docker Compose smoke test, the browser end-to-end tests in `e2e/`, the PostgreSQL integration tests in `integration/`, and a backup, restore and crash-recovery check with the bookings and ledger entries they create. The coverage table is in each run's summary; the full reports are in the `coverage-api`, `coverage-web`, `test-results-api`, `test-results-web`, `test-results-browser-e2e` and `test-results-integration` artifacts; the **API test report**, **Web test report**, **Browser E2E test report** and **PostgreSQL integration test report** with every test case are also in each run's summary.
- **Continuous delivery:** [CD workflow runs](https://github.com/Orkun174/token-learning-platform/actions/workflows/cd.yml) publish the `api` and `web` images to GitHub Container Registry on `main` and on `sprint-*` tags.
- **Static analysis:** [SonarQube workflow runs](https://github.com/Orkun174/token-learning-platform/actions/workflows/sonarqube.yml): quality gate, technical debt and open issues in each run's summary and in the `sonarqube-report` artifact.
- **Run the system:** `cp .env.example .env && docker compose up -d`, then open <https://localhost> (see [deployment.md](architecture/deployment.md) and the [operations runbook](https://github.com/Orkun174/token-learning-platform/blob/develop/docs/operations.md) for backup, restore and recovery).
- **MVP scope:** the nine Must stories in [product-backlog.md](product-backlog.md#5-sprint-3-mvp-and-estimate-summary) ([mvp issues](https://github.com/Orkun174/token-learning-platform/issues?q=label%3Amvp))

| # | Deliverable | Issue | Sub-issues | Owner (GitHub) | Artifact |
|---|---|---|---|---|---|
| D1 | First working version of the MVP | #153 | #110, #111, #112, #113, #114, #115, #116, #117, #118 | Alperen Vural (alprnvral04) and the story owners | [demo-scenario.md](demo-scenario.md), [backend/](https://github.com/Orkun174/token-learning-platform/tree/develop/backend), [web/](https://github.com/Orkun174/token-learning-platform/tree/develop/web) |
| D2 | GitHub Actions CI pipeline, Docker and Sprint 3 release | #154 | #156–#163, #168–#172 | Orkun Aydın Alper (Orkun174) | [ci.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/.github/workflows/ci.yml) ([#164](https://github.com/Orkun174/token-learning-platform/pull/164)), [docker-compose.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/docker-compose.yml) ([#165](https://github.com/Orkun174/token-learning-platform/pull/165)), [close-linked-issues.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/.github/workflows/close-linked-issues.yml) ([#166](https://github.com/Orkun174/token-learning-platform/pull/166)), test reports, [cd.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/.github/workflows/cd.yml) and [dependabot.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/.github/dependabot.yml) ([#173](https://github.com/Orkun174/token-learning-platform/pull/173)), [operations.md](https://github.com/Orkun174/token-learning-platform/blob/develop/docs/operations.md) ([#174](https://github.com/Orkun174/token-learning-platform/pull/174)), [sonarqube.yml](https://github.com/Orkun174/token-learning-platform/blob/develop/.github/workflows/sonarqube.yml) ([#175](https://github.com/Orkun174/token-learning-platform/pull/175)) |
| D3 | Automated unit tests with at least 50% coverage | #155 | #176, #181 | Berat Nur Yücesoy (beratycsy) | [test-strategy.md](test-strategy.md), [test-report.md](test-report.md), [CI results and coverage reports](https://github.com/Orkun174/token-learning-platform/actions?query=branch%3Adevelop+workflow%3ACI) |

## Sprint 2 – Requirements and Architecture

- **Milestone:** [Sprint 2](https://github.com/Orkun174/token-learning-platform/milestone/1) (due November 24, 2026)
- **Board:** [Sprint 2 - Token Learning Platform](https://github.com/users/Orkun174/projects/2)
- **Release:** [sprint-2](https://github.com/Orkun174/token-learning-platform/releases/tag/sprint-2) ([#109](https://github.com/Orkun174/token-learning-platform/issues/109))
- **Product backlog issues:** every user story is a GitHub issue with story points and priority: [user-story issues](https://github.com/Orkun174/token-learning-platform/issues?q=label%3Auser-story) (#110–#130)

| # | Deliverable | Issue | Sub-issues | Owner (GitHub) | Artifact |
|---|---|---|---|---|---|
| D1 | Software Requirements Specification and refined Product Backlog | #82 | #83, #84, #85 | Azat Onur Yücesoy (ycesonur), Alperen Vural (alprnvral04) | [srs.md](srs.md) ([#133](https://github.com/Orkun174/token-learning-platform/pull/133)), [product-backlog.md](product-backlog.md) |
| D2 | Non-functional requirements and quality-measure specification | #86 | #87, #88 | Berat Nur Yücesoy (beratycsy) | [nfr-quality.md](nfr-quality.md) ([#134](https://github.com/Orkun174/token-learning-platform/pull/134)) |
| D3 | Figma UI/UX prototypes and user-flow diagrams | #89 | #90, #91, #92 | Yusuf Enes Perçi (YusufEnes25) | [user-flows.md](ux/user-flows.md), [figma-prototypes.md](ux/figma-prototypes.md), [ux/README.md](ux/README.md) |
| D4 | C4 model and UML architecture document | #93 | #94, #95, #96, #97, #98, #99 | Arda Eyce (exaltedo2) | [architecture/README.md](architecture/README.md), [c4-model.md](architecture/c4-model.md), [data-model.md](architecture/data-model.md), [sequence-diagrams.md](architecture/sequence-diagrams.md), [deployment.md](architecture/deployment.md), [decisions.md](architecture/decisions.md), [openapi.yaml](../openapi.yaml) ([#143](https://github.com/Orkun174/token-learning-platform/pull/143), [#144](https://github.com/Orkun174/token-learning-platform/pull/144), [#146](https://github.com/Orkun174/token-learning-platform/pull/146)) |
| D5 | Sprint process: board, meeting records and retrospective | #100 | #101, #102, #103 | Yusuf Enes Perçi (YusufEnes25) | [sprint-1-retrospective.md](meetings/sprint-1-retrospective.md), [sprint-2-planning.md](meetings/sprint-2-planning.md), [sprint-2-standups.md](meetings/sprint-2-standups.md) |
| D6 | Repository, CI and Sprint 2 release | #104 | #105, #106, #107, #108, #109 | Orkun Aydın Alper (Orkun174) | [docs-check.yml](../.github/workflows/docs-check.yml) ([#131](https://github.com/Orkun174/token-learning-platform/pull/131)), this index, [CONTRIBUTIONS.md](../CONTRIBUTIONS.md), [sprint-2 release](https://github.com/Orkun174/token-learning-platform/releases/tag/sprint-2) |

## Sprint 1 – Project Foundation

- **Release:** [sprint-1](https://github.com/Orkun174/token-learning-platform/releases/tag/sprint-1)
- **Board:** [Sprint 1 - Token Learning Platform](https://github.com/users/Orkun174/projects/1)

This section maps each Sprint 1 deliverable from the assignment to its GitHub user story, issue, sub-issues, owner, and artifact, so the project documentation and the repository evidence can be matched directly.

| # | Deliverable | User story | Issue | Sub-issues | Owner (GitHub) | Artifact |
|---|---|---|---|---|---|---|
| 1 | Project Proposal | US01 | #3 | #33, #35, #37, #38, #39 | Azat Onur Yücesoy (ycesonur) | [project-proposal.docx](project-proposal.docx) |
| 2 | System Vision and Boundary | US02 | #7 | #40, #41, #43, #44, #46 | Arda Eyce (exaltedo2) | [system-vision.md](system-vision.md), [system-vision.docx](system-vision.docx) |
| 3 | OpenAPI Draft | US03 | #5 | #30, #31, #32, #34, #36 | Berat Nur Yücesoy (beratycsy) | [openapi.yaml](../openapi.yaml) |
| 4 | Team Roles and RACI Matrix | US04 | #4 | #27, #28, #29 | Yusuf Enes Perçi (YusufEnes25) | [team-roles-raci.docx](team-roles-raci.docx) |
| 5 | GitHub Repository and Git-Flow Workflow | US05 | #2 | #49, #50, #51, #52, #53 | Orkun Aydın Alper (Orkun174) | [README.md](../README.md) (developer workflow) |
| 6 | Initial Product Backlog | US06 | #6 | #42, #45, #47, #48 | Alperen Vural (alprnvral04) | [product-backlog.md](product-backlog.md), [product-backlog.docx](product-backlog.docx) |

## Notes

- Individual contributions, with links to issues, pull requests, and commits, are listed in [CONTRIBUTIONS.md](../CONTRIBUTIONS.md).
- Deliverable documents that are added to the repository should be placed in this `docs/` folder and linked in the **Artifact** column through a pull request.
