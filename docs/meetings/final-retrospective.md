# Final Retrospective

- **Target Date:** December 25, 2026
- **Tracking Issue:** Part of #212 (Refs #233)
- **Meeting Date:** December 24, 2026
- **Facilitator:** Yusuf Enes Perçi (`@YusufEnes25`)
- **Attendees:** Yusuf Enes Perçi (`@YusufEnes25`), Orkun Aydın Alper (`@Orkun174`), Azat Onur Yücesoy (`@ycesonur`), Alperen Vural (`@alprnvral04`), Berat Nur Yücesoy (`@beratycsy`), Arda Eyce (`@exaltedo2`)

## What Went Well

- **End-to-End Persistence and Ledger Integrity:** PostgreSQL and Prisma migrations (`ADR-03`), row-level locking, and the 21 migration tests plus CI integration and Playwright browser E2E suites ensured the double-entry ledger, escrow holds, and dispute resolutions behaved consistently across containers.
- **Real Authentication with Reliable Demo Fallback:** Shipping GitHub OAuth alongside the Docker demo mode (`docker-compose.demo.yml`) and `ADMIN_IDENTITIES` let the team verify real OAuth sign-in while keeping local demonstrations, CI, and stakeholder testing self-contained.
- **Fast Stakeholder Feedback Turnaround:** Running two external stakeholder validation sessions (#298, #300) surfaced concrete UX friction (booking confirmation messaging and hard-to-find token balance); combined with the Product Owner's own walkthrough findings (the Jitsi sign-in hint and `My Bookings` refresh behavior), all items were resolved and verified on `develop` in #296 before the freeze.
- **Clean Static Analysis and Documentation Alignment:** Final SonarQube analysis reported zero open issues (#309), final QA test coverage and browser E2E checks passed (#302), and architecture diagrams, OpenAPI specs, and final UI screenshots (#292, #306) stayed aligned with the deployed code.

## What Needs Improvement

- **Starting In-Memory Before PostgreSQL Wiring:** Building early sprint modules on in-memory stores delayed multi-container persistence and worker testing; wiring PostgreSQL from the first sprint would have reduced rework.
- **Late-Stage PR Merge and Coordination Bottlenecks:** Several approved documentation and contribution PRs accumulated near the final deadline, requiring extra follow-up before tagging the final release.
- **Environment-Specific Demo Friction:** Local Windows port 80 reservations and Jitsi's first-participant sign-in requirement surfaced late during demo preparation and validation; testing the full demo stack on each presenter's OS earlier would have caught them sooner.
- **Session Storage Trade-off (`localStorage`):** Keeping the JWT in `localStorage` (`ADR-11`) simplified reloads for the semester scope, but moving to an `HttpOnly` refresh token cookie would strengthen security in future iterations.

## Decisions & Action Items

| Action Item | Owner | Target |
|---|---|---|
| Merge approved architecture, defense, and contribution PRs (`#306`, `#307`, `#308`) into `develop` | Arda Eyce (`@exaltedo2`) | December 25, 2026 |
| Submit final `CONTRIBUTIONS.md` entry (`#234`) | Alperen Vural (`@alprnvral04`) | December 25, 2026 |
| Complete final acceptance criteria sign-off (`#232`) | Azat Onur Yücesoy (`@ycesonur`) | December 25, 2026 |
| Complete two timed demo rehearsals covering live flow and jury Q&A (`#228`) | Yusuf Enes Perçi (`@YusufEnes25`) & Arda Eyce (`@exaltedo2`) | December 25, 2026 |
| Merge `develop` into `main`, tag the final release, and verify the submission package (`#235`) | Orkun Aydın Alper (`@Orkun174`) | December 26, 2026 |
