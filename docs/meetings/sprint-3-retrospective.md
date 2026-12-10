# Sprint 3 Retrospective

- **Date:** December 10, 2026
- **Facilitator:** Yusuf Enes Perçi (`@YusufEnes25`)
- **Attendees:** Yusuf Enes Perçi (`@YusufEnes25`), Orkun Aydın Alper (`@Orkun174`), Azat Onur Yücesoy (`@ycesonur`), Alperen Vural (`@alprnvral04`), Berat Nur Yücesoy (`@beratycsy`), Arda Eyce (`@exaltedo2`)

## What Went Well (Sprint 3)

- **Full MVP Scope Delivered:** Completed all nine Sprint 3 Must stories (43 points: `US-01`, `US-03`, `US-04`, `US-06`, `US-07`, `US-08`, `US-09`, `US-10`, `US-12`) alongside `US-05` and `US-11` across the NestJS backend, scheduled worker, and React + Vite web client.
- **CI/CD Pipelines and Quality Gates:** Enforced lint, build, and >= 50% unit-test coverage gates (`ci.yml`), Docker Compose smoke checks (`#165`), automated issue closing on `develop` (`#166`), JUnit reports and container publishing (`#173`), backup/recovery verification (`#174`), and SonarQube analysis (`#175`).
- **Double-Entry Ledger and Contract Rigor:** Built an append-only, idempotent double-entry ledger (`ADR-04`) with transactional escrow holds, repeat-lesson limits, and RFC 9457 error responses aligned with `openapi.yaml`.
- **Twice-Weekly Stand-ups and Markdown Workflow:** Writing all meeting logs and specifications in Markdown with twice-weekly stand-ups (`docs/meetings/sprint-3-standups.md`) prevented binary merge conflicts and improved sprint visibility.

## What Needs Improvement (Sprint 3)

- **Mid-Sprint Ownership Reallocation (`US-01`):** Rebalancing DevOps scope left real Google/GitHub OAuth token verification temporarily unassigned mid-sprint until Arda (`@exaltedo2`) stepped in and delivered `#183`; explicit ownership handoffs at planning would prevent mid-sprint gaps.
- **In-Memory Store vs. PostgreSQL Wiring:** Core wallet and booking modules initially ran on in-memory stores while PostgreSQL/Prisma migrations (`ADR-03`) were being finalized, delaying end-to-end multi-container persistence with the auto-completion worker (`US-12`).
- **Project Board Permissions and Automation:** GitHub Project board write access and built-in `Item closed -> Done` workflow automation were not configured at sprint start, requiring manual card moves after merges.
- **Frontend-Backend Endpoint Parity:** Certain UI actions in `07-my-bookings` (listing all bookings, dispute submission, and ratings) were implemented ahead of their backend endpoints, requiring fallback handling until Sprint 4.

## Decisions & Action Items

| Action Item | Owner | Target |
|---|---|---|
| Verify all six team members have added their Sprint 3 entries to `CONTRIBUTIONS.md` before merging `develop` into `main` | Yusuf Enes Perçi (`@YusufEnes25`) | December 14, 2026 |
| Enable `Item closed -> Done` workflow automation and team write access on the Sprint 4 GitHub Project board at sprint kickoff | Orkun Aydın Alper (`@Orkun174`) & Yusuf Enes Perçi (`@YusufEnes25`) | Sprint 4 Start |
| Wire the double-entry ledger, bookings, and 24-hour completion worker (`US-12`) to PostgreSQL migrations (`ADR-03`) | Arda Eyce (`@exaltedo2`) & Alperen Vural (`@alprnvral04`) | Sprint 4 Week 1 |
| Implement remaining Should/Could endpoints (`US-13`/`US-14` disputes, `US-17` ratings, booking list) and connect them to `web/` | Implementation & Frontend Owners | Sprint 4 |
