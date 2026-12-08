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
