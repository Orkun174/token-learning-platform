# Final Acceptance Sign-off

- **Product Owner:** Azat Onur Yücesoy
- **Date:** 25 December 2026
- **Scope:** the [final scope](product-backlog.md#7-final-scope): all Must and Should stories, US-02, and the API of US-20
- **Checked version:** `develop`, commit `d499054`
- **Sprint 3 sign-off of the Must stories:** [acceptance-sign-off.md](acceptance-sign-off.md)

## Method

Each acceptance criterion of the backlog was compared with the automated tests and, where noted below, with the code. The web application was also used during development, and two people outside the team tried it ([stakeholder-validation.md](stakeholder-validation.md)). Not every criterion was repeated by hand in the web interface.

## Test results

- **CI on the checked commit:** the CI, OpenAPI validation, documentation check and SonarQube workflows passed.
- **Test report** (commit `22963c2`, [test-report.md](test-report.md)): 512 test executions, 506 passed, 0 failed, 6 skipped. The skipped cases need PostgreSQL and passed in the PostgreSQL run. After that commit only documents and comments in `.env.example` and `cd.yml` changed.
- **SonarQube** (commit `75514bc`, [sonarqube-report.md](sonarqube-report.md)): quality gate passed, no open issues, 83.6% coverage.

## Result

| Story | Summary | Priority | Decision |
| --- | --- | --- | --- |
| US-01 (#110) | Sign in with Google or GitHub | Must | Accepted with a limitation |
| US-04 (#111) | Token balance and held tokens | Must | Accepted |
| US-03 (#112) | Welcome balance | Must | Accepted |
| US-06 (#113) | Suggested price | Must | Accepted |
| US-07 (#114) | Publish a lesson listing | Must | Accepted |
| US-08 (#115) | Search lessons | Must | Accepted with a limitation |
| US-09 (#116) | Request a lesson slot | Must | Accepted with a limitation |
| US-10 (#117) | Confirm a booking and hold tokens | Must | Accepted |
| US-12 (#118) | Complete a lesson and pay the educator | Must | Accepted |
| US-11 (#119) | Cancel a booking and refund | Should | Accepted |
| US-13 (#120) | Open a dispute | Should | Accepted |
| US-15 (#121) | Meeting link | Should | Accepted with a limitation |
| US-17 (#122) | Rate the other side | Should | Accepted |
| US-05 (#123) | Transaction history | Should | Accepted |
| US-14 (#124) | Resolve a dispute | Should | Accepted with a limitation |
| US-02 (#126) | Profile with skills, interests and availability | Could | Accepted with a limitation |
| US-20 (#129) | Booking messages | Could | API accepted, no screen |

US-16, US-18, US-19 and US-21 are out of scope.

## Limitations

- **US-01:** the web application offers GitHub sign-in only. Google tokens are accepted by the API.
- **US-08:** the time search uses a weekly pattern read in one time zone. An educator without availability is not found by a time search.
- **US-09:** two requests for the same educator with overlapping but different start times can both be accepted if they arrive at the same moment. The repeated-lesson limit is set with `REPEAT_LESSON_LIMIT` (3 in `.env.example`).
- **US-15:** meet.jit.si asks the first person in a meeting room to sign in.
- **US-14:** `NO_SHOW` is a decision that the administrator selects; it is not set automatically when the dispute reason is `EDUCATOR_ABSENT`. Resolutions are written to the audit log, but there is no screen for it (US-21).
- **US-02:** the lesson search uses the availability, not the skills.
- **US-20:** only the API is built.

## Follow-ups

- Use the profile skills in the lesson search.
- Set `NO_SHOW` from the dispute reason, or change the acceptance criterion of US-14.
- Add a database rule against overlapping bookings.
- Build the messaging screen.
