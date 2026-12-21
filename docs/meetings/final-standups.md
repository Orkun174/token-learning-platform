# Final Stage Stand-ups

## Stand-up 1 — December 16, 2026

- **Format:** Asynchronous written status check via team channel
- **Participants:** `@YusufEnes25`, `@Orkun174`, `@alprnvral04`, `@ycesonur`, `@exaltedo2`, `@beratycsy`

### Member Updates

<<<<<<< HEAD

- **Yusuf Enes Perçi (`@YusufEnes25`):** Done: final planning, stand-ups, retrospective template (`docs/meetings/`) and RACI alignment (`Part of #212`, target Dec 25, 2026). Next: hold final retrospective after the meeting, record it in `docs/meetings/final-retrospective.md`, and track pending items #214 and #220. Blockers: None.


## Stand-up 2 — December 21, 2026

- **Format:** Asynchronous written status check via team channel
- **Participants:** `@YusufEnes25`, `@Orkun174`, `@alprnvral04`, `@ycesonur`, `@exaltedo2`, `@beratycsy`

### Stand-up 2 Member Updates

- **Yusuf Enes Perçi (`@YusufEnes25`):** Done: opened #237 progress on branch `feat/ui-screens-237` (`/profile` and role-gated `/admin` routes, `ProfileView.tsx`, `AdminDisputesView.tsx`, `users.ts`, `adminDisputes.ts`; 8 test files / 63 tests and build passing; PR kept as `Refs #237` pending US-02 fields, coverage/lint, and screenshots). Next: wire the GitHub sign-in button to `GET /api/auth/github/start` and add `/auth/callback` (`POST /api/auth/github/callback`) for #218 on December 22, and update `final-retrospective.md` after the meeting. Blockers: Waiting on Arda's #218 backend PR and #280 merge for end-to-end GitHub OAuth testing.
- **Arda Eyce (`@exaltedo2`):** Done: agreed #218 decision (keep `POST /auth/login` and add GitHub redirect/callback flow). Next: open backend PR for `GET /api/auth/github/start` and `POST /api/auth/github/callback`, and review #280. Blockers: None reported.
- **Orkun Aydın Alper (`@Orkun174`):** Done: prepared secret configuration and demo/stub fallback mode in #280; reviewed #265. Next: create GitHub OAuth App (`https://localhost/auth/callback`) keeping secret private, wire CI tests in #222 after #265 merges, and test GitHub sign-in with the team on December 22. Blockers: None reported.
- **Alperen Vural (`@alprnvral04`):** Next: confirm `ADMIN_IDENTITIES` status. Blockers: None reported.
- **Berat Nur Yücesoy (`@beratycsy`):** Done: #265 reviewed by Orkun with no issues found. Next: merge #265 so CI wiring in #222 can proceed. Blockers: None reported.
- **Azat Onur Yücesoy (`@ycesonur`):** Next: align on stakeholder test readiness (December 23, 2026) with stub/demo mode as fallback if needed. Blockers: None reported.
=======
- Arda Eyce (@exaltedo2): Merged #279 (GitHub sign-in backend) and reviewed #280, #281, #282, and #283. Next: final architecture update (#226).

Yusuf Enes Perçi (@YusufEnes25): Merged #281, #284 is in, and #285 (feat/oauth-signin-218, Refs #218) is open with stub-mode Demo Pupil and Demo Educator buttons restored; the blocker on #279 and #280 is cleared (pending final CI checks on #285).

Orkun Aydın Alper (@Orkun174): OAuth App is ready; merged #280 and #283.

Berat Nur Yücesoy (@beratycsy): Merged #265.

Azat Onur Yücesoy (@ycesonur): Demo scenario (#282) is approved.
>>>>>>> ccb2c03 (docs: update final standup entry (Refs #284))
