# MVP Acceptance Sign-off

- **Product Owner:** Azat Onur Yücesoy
- **Date:** 10 December 2026
- **Scope:** the nine Must stories (43 points) of the [product backlog](product-backlog.md)
- **Checked version:** `develop`, commit `6da5244`

## Method

Each acceptance criterion was compared with the automated tests. On this version, 170 unit tests and 15 end-to-end API tests pass. The web interface was not tested manually.

## Result

| Story | Summary | Decision |
| --- | --- | --- |
| US-01 (#110) | Sign in with Google or GitHub | Accepted |
| US-04 (#111) | Token balance and held tokens | Accepted |
| US-03 (#112) | Welcome balance | Accepted |
| US-06 (#113) | Suggested price | Accepted |
| US-07 (#114) | Publish a lesson listing | Accepted |
| US-08 (#115) | Search lessons | Accepted with a limitation |
| US-09 (#116) | Request a lesson slot | Accepted |
| US-10 (#117) | Confirm a booking and hold tokens | Accepted |
| US-12 (#118) | Complete a lesson and pay the educator | Accepted |

## Known limitations

- US-08: `from` and `to` are validated but do not filter the results, because listings have no availability data. Listings have no ratings yet, so a `minRating` above 0 returns no listings.
- Listings, bookings and the ledger are kept in memory and are lost when the API restarts.

## Follow-ups

- Add educator availability (US-02) and then the time filter of US-08.
- Move the data to PostgreSQL.
- Fix the repeated-lesson limit in the SRS (BR-12): the code default is 5 and `.env.example` uses 3.
