# Sprint 3 Stand-ups

## Stand-up 1 — December 8, 2026 (Mid-Sprint Checkpoint)

- **Format:** Asynchronous written status check via team channel
- **Participants:** `@YusufEnes25`, `@Orkun174`, `@alprnvral04`, `@ycesonur`, `@exaltedo2`, `@beratycsy`

### Member Updates

- **Orkun Aydın Alper (`@Orkun174`):**
  - *Done:* Merged initial NestJS (`backend/`), React + Vite (`web/`), and GitHub Actions CI (`ci.yml` with 50% coverage gate) skeletons to `develop`; opened feature branches for Docker Compose, issue auto-close, and test/CD workflows.
  - *Next:* Finalize the Docker, test reports/CD, backup/recovery, and SonarQube PRs (#165, #173–#175), and the Sprint 3 release.
  - *Blockers:* None.
- **Arda Eyce (`@exaltedo2`):**
  - *Done:* Aligned modular monolith boundaries (ADR-01) and `openapi.yaml` contracts.
  - *Next:* Finalize PostgreSQL migrations from `data-model.md` and implement `US-12` (`#118`) 24-hour auto-completion worker job.
  - *Blockers:* None.
- **Alperen Vural (`@alprnvral04`):**
  - *Done:* Started double-entry ledger, wallet balance (`US-04`), welcome grant (`US-03`), and booking/escrow (`US-09`, `US-10`) implementation on `feature/US03-US04-US05-US09-US10-wallet-bookings`.
  - *Next:* Merge ledger foundation, `US-03`, and `US-04` to `develop` first, then complete `US-09` and `US-10`.
  - *Blockers:* Needs `US-01` auth guard merged on `develop` for end-to-end session integration.
- **Azat Onur Yücesoy (`@ycesonur`):**
  - *Done:* Reviewed Sprint 3 MVP acceptance criteria and demo flow.
  - *Next:* Implement `US-06` (`#113` price suggestion), `US-07` (`#114` lesson creation), and `US-08` (`#115` lesson search).
  - *Blockers:* Waiting for base database entities and auth middleware on `develop`.
- **Berat Nur Yücesoy (`@beratycsy`):**
  - *Done:* Drafted Sprint 3 test strategy on `feature/S3-D3-test-strategy` mapped to `docs/nfr-quality.md`.
  - *Next:* Add acceptance tests covering HTTP `401`, `403`, `409`, and `PRICE_OUT_OF_RANGE` error codes as *Must* PRs land.
  - *Blockers:* None.
- **Yusuf Enes Perçi (`@YusufEnes25`):**
  - *Done:* Published Sprint 3 planning and mid-sprint stand-up records (`docs/meetings/`); confirmed role-based task assignments with the team.
  - *Next:* Implement React + Vite routing and `01-sign-in` screen in `web/`, followed by `03-wallet` through `07-my-bookings`.
  - *Blockers:* None.

## Stand-up 2 — December 10, 2026

- **Format:** Asynchronous written status check via team channel
- **Participants:** `@YusufEnes25`, `@Orkun174`, `@alprnvral04`, `@ycesonur`, `@exaltedo2`, `@beratycsy`

### Stand-up 2 Member Updates

- **Orkun Aydın Alper (`@Orkun174`):**
  - *Done:* Merged Docker Compose (`#165`), JUnit test reports/CD/Dependabot (`#173`), backup/restore/recovery (`#174`), and SonarQube analysis (`#175`) workflows to `develop`.
  - *Next:* Finalize deployment documentation, verify end-to-end integration on `develop`, and prepare the `develop` to `main` Sprint 3 release.
  - *Blockers:* None.
- **Alperen Vural (`@alprnvral04`):**
  - *Done:* Merged double-entry ledger, wallet balance (`US-04`), welcome grant (`US-03`), transaction history (`US-05`), booking request (`US-09`), and escrow hold (`US-10`) in PR `#178` with 72 unit tests and 7 E2E tests.
  - *Next:* Verify end-to-end integration with real OAuth (`US-01`) and lesson modules on `develop`, and add Sprint 3 entry to `CONTRIBUTIONS.md`.
  - *Blockers:* None.
- **Azat Onur Yücesoy (`@ycesonur`):**
  - *Done:* Implemented and merged price suggestion (`US-06`), lesson creation (`US-07`), lesson search (`US-08`), and the Sprint 3 demo scenario (`docs/demo-scenario.md`).
  - *Next:* Verify demo scenario acceptance criteria against the integrated stack and add Sprint 3 entry to `CONTRIBUTIONS.md`.
  - *Blockers:* None.
- **Arda Eyce (`@exaltedo2`):**
  - *Done:* Implemented and merged provider sign-in with Google/GitHub token verification (US-01, #183), booking cancellation/refund (US-11, #186) and the 24-hour auto-completion job (US-12, #184), and updated the deployment view after the Docker set-up (#189).
  - *Next:* Finalize architectural review checks on `develop` and add Sprint 3 entry to `CONTRIBUTIONS.md`.
  - *Blockers:* None.
- **Berat Nur Yücesoy (`@beratycsy`):**
  - *Done:* Merged Sprint 3 test strategy (`docs/test-strategy.md`, PR `#177`) and added API and frontend acceptance/component tests on `develop`.
  - *Next:* Complete the Sprint 3 test report with coverage results and add Sprint 3 entry to `CONTRIBUTIONS.md`.
  - *Blockers:* None.
- **Yusuf Enes Perçi (`@YusufEnes25`):**
  - *Done:* Merged Web MVP UI screens (`01-sign-in`, `03-wallet`, `04-lesson-search`, `05-lesson-detail`, `06-create-lesson`, `07-my-bookings`) in PR `#179` and Sprint 3 planning/stand-up records in PR `#180`; updated the project board.
  - *Next:* Add Sprint 3 entry to `CONTRIBUTIONS.md`, verify frontend-to-backend integration on `develop`, and prepare the Sprint 3 retrospective (`docs/meetings/sprint-3-retrospective.md`).
  - *Blockers:* None.
