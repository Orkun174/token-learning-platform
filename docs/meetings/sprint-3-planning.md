# Sprint 3 Planning

- **Date:** December 3, 2026 (Mid-Sprint Review: December 8, 2026)
- **Delivery Deadline:** December 14, 2026, 23:59
- **Facilitator:** Yusuf Enes Perçi (`@YusufEnes25`)
- **Attendees:** Yusuf Enes Perçi (`@YusufEnes25`), Orkun Aydın Alper (`@Orkun174`), Azat Onur Yücesoy (`@ycesonur`), Alperen Vural (`@alprnvral04`), Berat Nur Yücesoy (`@beratycsy`), Arda Eyce (`@exaltedo2`)
- **Sprint Goal:** Deliver all 9 *Must* (MVP) user stories (43 story points) on `develop`, pass CI with at least 50% unit/API test coverage, verify acceptance criteria, and release a deployed working system tagged `sprint-3`.

## Decisions

- **Tech Stack Confirmation:** Confirmed NestJS (`backend/`), React + Vite + TypeScript (`web/`), PostgreSQL, and background worker (`worker.ts`) as the implementation stack.
- **Approval of Role-Based Engineering Tasks:** Agreed on proposed engineering deliverables so every team member contributes code and tests—Arda (`backend/` skeleton, PostgreSQL migrations, OpenAPI alignment), Yusuf (`web/` MVP screens per ADR-08), and Berat (test strategy, acceptance tests, coverage tracking, and test report).
- **Critical-Path Mitigation:** `US-01` (`#110`) and Alperen's 20-point ledger/wallet/booking core (`US-04`, `US-03`, `US-09`, `US-10`) are prioritized first; pair programming will be triggered immediately if `US-09` or `US-10` slips past December 10.
- **Git History Preservation:** Branching from `develop` via `feature/` or `docs/` branches with PR reviews; no `force-push` is permitted, and merged branches must not be deleted.

## Action Items & Story Assignments

| Member (GitHub) | Role | Must Stories | Points | Additional / Agreed Responsibilities |
|---|---|---|---:|---|
| Orkun Aydın Alper (`@Orkun174`) | DevOps Engineer | `US-01` (`#110`) | 5 | GitHub Actions CI (`ci.yml` with >= 50% coverage gate), issue auto-close workflow, Docker Compose (`api`, `worker`, PostgreSQL, Nginx), live deployment, `develop` -> `main` merge, `sprint-3` tag/release, MS Teams submission |
| Alperen Vural (`@alprnvral04`) | Implementation Engineer | `US-04` (`#111`), `US-03` (`#112`), `US-09` (`#116`), `US-10` (`#117`) | 20 | Double-entry ledger module (ADR-04), wallet balance, welcome grant, booking request, and escrow hold |
| Azat Onur Yücesoy (`@ycesonur`) | Product Owner | `US-06` (`#113`), `US-07` (`#114`), `US-08` (`#115`) | 13 | Price suggestion, lesson creation (`+/-50%` range check), lesson search, acceptance criteria sign-off, demo scenario |
| Arda Eyce (`@exaltedo2`) | Architect | `US-12` (`#118`) | 5 | Modular monolith skeleton (ADR-01), PostgreSQL migrations (`data-model.md`), `openapi.yaml` compliance, architectural PR reviews; *Should*: `US-11` (`#119`) |
| Yusuf Enes Perçi (`@YusufEnes25`) | Scrum Master | — | 0 | Sprint 3 planning, twice-weekly stand-ups, mid-sprint checkpoint, retrospective (`docs/meetings/`), `CONTRIBUTIONS.md` check, React + Vite MVP UI (`01`, `03`–`07` per ADR-08); *Should*: `US-13` (`#120`) |
| Berat Nur Yücesoy (`@beratycsy`) | QA Engineer | — | 0 | Test strategy (`nfr-quality.md`), acceptance tests (`401`, `403`, `409`, `PRICE_OUT_OF_RANGE`), PR test reviews, coverage tracking (>= 50%), final test report; *Should*: `US-17` (`#122`) |

## Milestone Schedule

- **December 4, 2026:** Tech stack decision, backend/frontend project skeletons, and CI workflow setup.
- **December 8, 2026 (Mid-Sprint Checkpoint):** `US-01`, `US-03`, `US-04`, and `US-06` merged to `develop`; `01-sign-in` screen functional.
- **December 11, 2026:** All 9 *Must* stories merged to `develop` with green CI and coverage >= 50%.
- **December 12–13, 2026:** Acceptance testing, bug fixes, `CONTRIBUTIONS.md` Sprint 3 updates, `develop` -> `main` merge, and `sprint-3` release tag.
- **December 14, 2026 (23:59):** Final submission on MS Teams.
