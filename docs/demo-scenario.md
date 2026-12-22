# Final Demo Scenario

Owner: Product Owner. This scenario walks through the final product in one story: sign-in, profile and availability, lesson listing, date search, booking and escrow, a dispute resolved by the administrator, a second booking that survives a restart, and its completion with the ratings. It covers the Must and Should stories and US-02.

The live presentation uses the [short demo](#short-demo-about-7-minutes). The full scenario under [Steps](#steps) is for the rehearsal and for questions about a single story.

## Before the demo

- **Computer:** the demo runs on the DevOps engineer's MacBook. The backup is the Product Owner's Mac. Both need Docker.
- **Release:** start the tagged final release, not a newer commit.
- **Settings:** copy `.env.example` to `.env`, set the values below and open <https://localhost>. The browser warns about the self-signed certificate; continue.
- **Build first:** build both modes before the demo, so switching does not need a build: `docker compose build`, then `docker compose -f docker-compose.yml -f docker-compose.demo.yml build`.
- **GitHub sign-in (step 2):** the client ID and secret are kept only in the `.env` of the demo computer. The callback URL of the OAuth App is `https://localhost/auth/callback`.
- **Demo mode (from step 3, #280):** `docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d`. The sign-in page shows the buttons **Demo Pupil**, **Demo Educator** and **Demo Admin**. Demo Admin is an administrator without any extra setting.
- **Three browser windows:** the session is stored per browser, so use a normal window for the educator, a private window for the pupil and a second browser for the administrator.

```dotenv
DISPUTE_WINDOW_HOURS=0.05
AUTO_COMPLETE_INTERVAL_SECONDS=10
AVAILABILITY_TIME_ZONE=Europe/Istanbul
```

`0.05` hours is 3 minutes and the completion job checks every 10 seconds, so a lesson completes a few minutes after it ends. The availability is read in the Istanbul time zone, so the times typed in the profile match the times of the search.

## Characters

| Role | Account | Balance before first sign-in |
|---|---|---|
| Real sign-in (step 2 only) | The DevOps engineer's GitHub account | none |
| Educator | Demo Educator | none |
| Pupil | Demo Pupil | none |
| Administrator | Demo Admin | none |

## Short demo (about 7 minutes)

No step waits for a lesson to end. One dispute is prepared before the demo. When the administrator releases its tokens to the educator, that lesson is completed at once.

### Preparation (about 5 minutes, on the day before or earlier the same day)

1. Run `docker compose down -v`, then start the demo mode.
2. Demo Educator sets the display name "Ayşe Kaya" and publishes a lesson: Python, BEGINNER, **15 minutes**, **10 tokens**.
3. A second pupil books that lesson 2 to 3 minutes ahead. To sign in as the second pupil, type `demo-pupil-2` in the token box and select **Continue with GitHub**. This keeps the 10 tokens of Demo Pupil for the live booking.
4. Demo Educator confirms the booking.
5. When the lesson has started, the second pupil opens a dispute: reason "Other", details "Audio problem".
6. Sign out in every window and switch back with `docker compose up -d`.

The data stays when Docker or the computer is closed. After the preparation, do not run `docker compose down -v` and do not resolve the dispute. Every rehearsal uses up the prepared dispute, so repeat the preparation after it.

### Live steps

| # | Time | Action | Expected result | Presenter |
|---|---|---|---|---|
| 1 | 1 min | Explains the problem and the idea of the product | | Product Owner |
| 2 | 1 min | Signs in with their own GitHub account, signs out and starts the demo mode | GitHub sign-in works. The sign-in page then shows the demo buttons | DevOps engineer |
| 3 | 1 min | Explains the architecture while the demo mode starts | | Architect |
| 4 | 1 min | Demo Pupil searches "Python" and opens the lesson | The lesson of Ayşe Kaya is still there after the switch, with its price indicator | Scrum Master |
| 5 | 1.5 min | Demo Pupil requests the lesson for the next day, Demo Educator confirms it, both select **Refresh** in My Bookings | PENDING, then CONFIRMED. The pupil's balance drops from 10 to 0 and the tokens are held in escrow | Implementation engineer |
| 6 | 1 min | Demo Admin opens Admin and selects **Release** on the prepared dispute. Demo Educator selects **Refresh** in My Bookings and rates the second pupil | The educator's balance goes from 10 to 20, the prepared booking is COMPLETED and the rating is saved | QA engineer |
| 7 | 0.5 min | Names the tests and the CI checks | | QA engineer |

The times and the presenters are a proposal, to be agreed and measured in the rehearsal (#228).

If someone asks what happens without a dispute: the tokens go to the educator automatically 24 hours after the end of the lesson (`DISPUTE_WINDOW_HOURS`, set to 3 minutes for the demo).

## Steps

| # | Actor | Action | Expected result | Story |
|---|---|---|---|---|
| 1 | Presenter | Starts from a clean database (`docker compose down -v`, then `docker compose up -d`) and opens the web application | The application opens at <https://localhost> | D1 |
| 2 | DevOps engineer | Signs in with their own GitHub account, signs out, and switches to the demo mode without deleting the data | GitHub sign-in works. After the switch the sign-in page shows the demo buttons | US-01 |
| 3 | Educator | Selects Demo Educator and opens the wallet | The first sign-in is marked as new. Balance is 10 tokens (welcome grant), 0 held in escrow | US-01, US-03, US-04 |
| 4 | Educator | Fills the profile: name, bio, skill "Python", and a weekly availability for the demo weekday (for example Monday 18:00 to 20:00) | The profile is saved and shown again after a reload | US-02 |
| 5 | Educator | Adds an availability that ends before it starts (20:00 to 18:00) and saves | Rejected with 400 INVALID_AVAILABILITY_RANGE, nothing is saved | US-02 |
| 6 | Educator | Asks for a suggested price for subject "Python", level BEGINNER | With no listings yet: suggested price 10, allowed range 5 to 15 | US-06 |
| 7 | Educator | Tries to publish the lesson at 20 tokens | The form does not accept a price outside the range (the API would answer 400 PRICE_OUT_OF_RANGE) | US-07 |
| 8 | Educator | Sets Duration (minutes) to 15 (the form starts at 60) and publishes the lesson at 10 tokens | Listing is created with the suggested price and the indicator AROUND_AVERAGE | US-07 |
| 9 | Pupil | Selects Demo Pupil in a private window | Welcome grant of 10 tokens, balance 10 | US-01, US-03 |
| 10 | Pupil | Searches "Python" with a maximum price of 15 | The educator's lesson appears with the indicator AROUND_AVERAGE | US-08 |
| 11 | Pupil | Searches "Python" with a maximum price of 5 | Empty list, no error | US-08 |
| 12 | Pupil | Searches "Python" with a date range inside the educator's availability, then with a range outside it | The lesson appears in the first search and not in the second | US-08, US-02 |
| 13 | Pupil | Requests a slot for a 15-minute lesson that starts in 2 minutes | Booking is created as PENDING. The pupil does not choose the price, the server sets it to 10. No tokens are held yet | US-09 |
| 14 | Educator | Opens My Bookings and confirms the booking | Status CONFIRMED. The pupil's balance drops from 10 to 0 and 10 tokens are held in escrow. The meeting link (Jitsi) is shown | US-10, US-15 |
| 15 | Pupil | Opens the wallet and the transaction history | Balance 0, held tokens 10, the escrow hold is listed | US-04, US-05 |
| 16 | Pupil | When the lesson has started, opens a dispute (allowed from the start of the lesson until 3 minutes after its end) | The tokens stay held and the booking is not completed automatically | US-13 |
| 17 | Administrator | Selects Demo Admin in the second browser, opens Admin and resolves the dispute by refunding the pupil | The held tokens go back to the pupil, who has 10 tokens again, and the slot is free. There is no audit log screen, so only the refund and the dispute status are shown | US-14 |
| 18 | Pupil and educator | The pupil requests a second 15-minute lesson that starts in 2 minutes and the educator confirms it | 10 tokens are held in escrow again | US-09, US-10 |
| 19 | Presenter | Restarts the stack without deleting the data (`docker compose -f docker-compose.yml -f docker-compose.demo.yml restart`) | The same users, listings, bookings and balances are still there, and the booking goes on | D1 |
| 20 | System | About 20 minutes after step 18 the second lesson completes | Held tokens move to the educator. The educator's balance is 20 and the pupil's held tokens are 0 | US-12 |
| 21 | Pupil and educator | Rate each other (1 to 5) | The ratings are saved and the educator's rating shows in the search | US-17 |

## Order and timing

- **The first booking (steps 13 to 17) needs no waiting.** A dispute can be opened as soon as the lesson starts, so it takes about 2 to 3 minutes. After the refund the pupil has 10 tokens again and the slot of the educator is free, which is why the second booking in step 18 works. Two active bookings of one educator cannot overlap, and one booking holds all 10 tokens.
- **The second booking (steps 18 to 21)** needs about 20 minutes to complete. Show the restart while it runs and finish with its completion and the ratings.
- The full scenario takes about **25 to 30 minutes**. The live presentation uses the short demo above.
- Rehearse it twice from a clean start (issue #228) and check the timing there, including the switch to the demo mode in step 2.

## Who presents what

A proposal for the full scenario, to be agreed by the team in #228. The presenters of the short demo are in its own table.

| Order | Part | Steps | Presenter |
|---|---|---|---|
| 1 | Problem, requirements, stories | before step 1 | Product Owner |
| 2 | Architecture and its trade-offs | before step 1 | Architect |
| 3 | Start, GitHub sign-in, demo mode | 1, 2 | DevOps engineer |
| 4 | Profile, listing, price, search | 3 to 12 | Product Owner |
| 5 | Booking and escrow | 13 to 15 | Implementation engineer |
| 6 | Dispute and administrator | 16, 17 | Architect |
| 7 | Second booking | 18 | Implementation engineer |
| 8 | Restart | 19 | DevOps engineer |
| 9 | Completion | 20 | Implementation engineer |
| 10 | Interface and ratings | 21 | Scrum Master |
| 11 | Tests and quality | after step 21 | QA engineer |

## Backup plan

- **GitHub sign-in fails:** skip it, switch to the demo mode directly and say that the real sign-in needs an OAuth application registered at the provider.
- **Docker does not start:** use the second computer. As a last resort run the API and the web application without Docker (`npm run start:dev` in `backend` and `npm run dev` in `web`); the data is then kept in memory only.
- **The lesson takes too long to complete:** the pupil opens a dispute on it and the administrator selects **Release**. The lesson is completed at once, so steps 20 and 21 can be shown on it.
- **The video service is not reachable:** the booking and the tokens are not affected (BR-11); show the generated link only.

## Notes for the demo

- The lesson price is 10 so that the pupil's welcome grant (10 tokens) covers it exactly.
- Price indicator rule (PO decision, issue #115): within 10% of the average is AROUND_AVERAGE, below is BELOW_AVERAGE, above is ABOVE_AVERAGE.
- Default suggested price when no listings exist is 10 tokens (PO decision, issue #113).
- Open pages do not update by themselves. After the other person acts, open the tab again (for example My Bookings) before showing the result.
- Jitsi asks the first person in a meeting room to sign in (Google, GitHub or Facebook). Sign in before joining, or only show the link.
- Known limits to name if asked: Google sign-in is not included (GitHub only), one time zone for the availability, the search does not use the skills of the profile, two bookings of one educator at overlapping times can both pass in a rare race, the messaging screen is not built (US-20 has the API only), and there is no audit log screen.
