# Final Demo Scenario

Owner: Product Owner. This scenario walks through the final product in one story: sign-in, profile and availability, lesson listing, date search, booking and escrow, a dispute resolved by the administrator, the data surviving a restart, and the completed lesson with ratings. It covers the Must and Should stories and US-02. Parts marked **[pending]** wait for work that is not merged yet and are filled in before the demo.

## Before the demo

- **Computer:** the demo runs on a computer with Docker (the DevOps engineer's), with a second one as a backup.
- **Release:** start the tagged final release, not a newer commit.
- **Start:** copy `.env.example` to `.env`, set the values below, run `docker compose up -d` and open <https://localhost>. The browser warns about the self-signed certificate; continue.
- **Sign-in:** GitHub sign-in with the client ID and secret kept only in the `.env` of the demo computer **[pending, #218]**. The backup is the demo mode with test accounts **[pending]**.
- **Administrator:** the account that resolves the dispute is set with `ADMIN_IDENTITIES` in `.env` **[pending]**.

```dotenv
DISPUTE_WINDOW_HOURS=0.05
AUTO_COMPLETE_INTERVAL_SECONDS=10
AVAILABILITY_TIME_ZONE=Europe/Istanbul
```

`0.05` hours is 3 minutes and the completion job checks every 10 seconds, so a lesson completes a few minutes after it ends. The availability is read in the Istanbul time zone, so the times typed in the profile match the times of the search.

## Characters

| Role | Account | Balance before first sign-in |
|---|---|---|
| Educator | GitHub account A | none |
| Pupil | GitHub account B | none |
| Administrator | GitHub account C, listed in `ADMIN_IDENTITIES` | none |

## Steps

| # | Actor | Action | Expected result | Story |
|---|---|---|---|---|
| 1 | Presenter | Starts from a clean database (`docker compose down -v`, then `docker compose up -d`) and opens the web application | The application opens at <https://localhost> | D1 |
| 2 | Educator | Signs in with GitHub account A **[pending]** | A session is created, the first sign-in is marked as new | US-01 |
| 3 | Educator | Opens the wallet | Balance is 10 tokens (welcome grant), 0 held in escrow | US-03, US-04 |
| 4 | Educator | Fills the profile: name, bio, skill "Python", and a weekly availability for the demo weekday (for example Monday 18:00 to 20:00) **[pending, profile screen #237]** | The profile is saved and shown again after a reload | US-02 |
| 5 | Educator | Enters an availability that ends before it starts (20:00 to 18:00) **[pending, profile screen #237]** | Rejected with 400 INVALID_AVAILABILITY_RANGE, nothing is saved | US-02 |
| 6 | Educator | Asks for a suggested price for subject "Python", level BEGINNER | With no listings yet: suggested price 10, allowed range 5 to 15 | US-06 |
| 7 | Educator | Tries to publish the lesson at 20 tokens | Rejected with 400 PRICE_OUT_OF_RANGE | US-07 |
| 8 | Educator | Publishes the lesson at 10 tokens | Listing is created with the suggested price and the indicator AROUND_AVERAGE | US-07 |
| 9 | Pupil | Signs in with account B | Welcome grant of 10 tokens, balance 10 | US-01, US-03 |
| 10 | Pupil | Searches "Python" with a maximum price of 15 | The educator's lesson appears with the indicator AROUND_AVERAGE | US-08 |
| 11 | Pupil | Searches "Python" with a maximum price of 5 | Empty list, no error | US-08 |
| 12 | Pupil | Searches "Python" with a date range inside the educator's availability, then with a range outside it | The lesson appears in the first search and not in the second | US-08, US-02 |
| 13 | Pupil | Requests a slot for the educator's lesson (a 15-minute lesson that starts in 2 minutes) | Booking is created as PENDING. The pupil does not choose the price, the server sets it to 10 | US-09 |
| 14 | Educator | Confirms the booking | Status CONFIRMED. The pupil's balance drops from 10 to 0 and 10 tokens are held in escrow. The meeting link (Jitsi) is shown | US-10, US-15 |
| 15 | Pupil | Checks the wallet and the transaction history | Balance 0, held tokens 10, the escrow hold is listed | US-04, US-05 |
| 16 | Pupil | After the lesson of a second booking, opens a dispute within the window | The tokens stay held and the booking is not completed automatically | US-13 |
| 17 | Administrator | Signs in with account C and resolves the dispute by refunding the pupil **[pending, administrator account and screen]** | The held tokens go back to the pupil, the resolution is written to the audit log | US-14 |
| 18 | Presenter | Restarts the stack without deleting the data (`docker compose restart`) | The same users, listings, bookings and balances are still there | D1 |
| 19 | System | About 20 minutes after step 13 the first lesson completes | Held tokens move to the educator. The educator's balance is 20 and the pupil's held tokens are 0 | US-12 |
| 20 | Pupil and educator | Rate each other (1 to 5) | The ratings are saved and the educator's rating shows in the search | US-17 |

## Order and timing

- **Start the booking of step 13 early.** Step 19 happens about 20 minutes later, so show steps 14 to 18 while it runs and come back to steps 19 and 20 at the end.
- **The second booking (step 16)** is a separate 15-minute lesson. The dispute has to be opened in the 3 minutes after that lesson ends. **[to be checked in the first rehearsal]**
- The whole scenario takes about 15 minutes of presenting. Rehearse it twice from a clean start (issue #228).

## Who presents what

A proposal, to be agreed by the team in #228.

| Part | Steps | Presenter |
|---|---|---|
| Problem, requirements, stories | before step 1 | Product Owner |
| Start, Docker, restart | 1, 18 | DevOps engineer |
| Sign-in, profile, listing, price, search | 2 to 12 | Product Owner |
| Booking, escrow, completion | 13 to 15, 19 | Implementation engineer |
| Dispute and administrator | 16, 17 | Architect |
| Interface and ratings | 20 | Scrum Master |
| Tests and quality | after step 20 | QA engineer |

## Backup plan

- **GitHub sign-in fails:** switch to the demo mode with the test accounts **[pending]** and say that the real sign-in needs an OAuth application registered at the provider.
- **Docker does not start:** use the second computer. As a last resort run the API and the web application without Docker (`npm run start:dev` in `backend` and `npm run dev` in `web`); the data is then kept in memory only.
- **The lesson takes too long to complete:** prepare one booking about 25 minutes before the demo, so a completed lesson is already there for steps 19 and 20.
- **The video service is not reachable:** the booking and the tokens are not affected (BR-11); show the generated link only.

## Notes for the demo

- The lesson price is 10 so that the pupil's welcome grant (10 tokens) covers it exactly.
- Price indicator rule (PO decision, issue #115): within 10% of the average is AROUND_AVERAGE, below is BELOW_AVERAGE, above is ABOVE_AVERAGE.
- Default suggested price when no listings exist is 10 tokens (PO decision, issue #113).
- Known limits to name if asked: Google sign-in is not included (GitHub only), one time zone for the availability, two bookings of one educator at overlapping times can both pass in a rare race, and the messaging screen is not built (US-20 has the API only).
