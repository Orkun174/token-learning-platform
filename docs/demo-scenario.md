# Final Demo Scenario

Owner: Product Owner. This scenario walks through the final product in one story: sign-in, profile and availability, lesson listing, date search, booking and escrow, a dispute resolved by the administrator, a second booking that survives a restart, and its completion with the ratings. It covers the Must and Should stories and US-02. Parts marked **[pending]** wait for work that is not merged yet and are filled in before the demo.

## Before the demo

- **Computer:** the demo runs on a computer with Docker. The DevOps engineer's computer has no Docker (see #270 and #280), so the computer is chosen and named here **[pending]**, with a second one as a backup.
- **Release:** start the tagged final release, not a newer commit.
- **Start:** copy `.env.example` to `.env`, set the values below, run `docker compose up -d` and open <https://localhost>. The browser warns about the self-signed certificate; continue.
- **Sign-in:** GitHub sign-in, with the client ID and secret kept only in the `.env` of the demo computer **[pending, #218]**.
- **Demo mode (backup sign-in, #280):** `docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build`. It offers test accounts. It has no administrator account until `ADMIN_IDENTITIES` is merged **[pending]**.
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
| 13 | Pupil | Requests a slot for a 15-minute lesson that starts in 2 minutes | Booking is created as PENDING. The pupil does not choose the price, the server sets it to 10 | US-09 |
| 14 | Educator | Confirms the booking | Status CONFIRMED. The pupil's balance drops from 10 to 0 and 10 tokens are held in escrow. The meeting link (Jitsi) is shown | US-10, US-15 |
| 15 | Pupil | Checks the wallet and the transaction history | Balance 0, held tokens 10, the escrow hold is listed | US-04, US-05 |
| 16 | Pupil | When the lesson has started, opens a dispute (allowed from the start of the lesson until 3 minutes after its end) | The tokens stay held and the booking is not completed automatically | US-13 |
| 17 | Administrator | Signs in with account C and resolves the dispute by refunding the pupil **[pending, administrator account and screen]** | The held tokens go back to the pupil, who has 10 tokens again, and the slot is free. There is no audit log screen, so only the refund and the dispute status are shown | US-14 |
| 18 | Pupil and educator | The pupil requests a second 15-minute lesson that starts in 2 minutes and the educator confirms it | 10 tokens are held in escrow again | US-09, US-10 |
| 19 | Presenter | Restarts the stack without deleting the data (`docker compose restart`, with the same `-f` files in the demo mode) | The same users, listings, bookings and balances are still there, and the booking goes on | D1 |
| 20 | System | About 20 minutes after step 18 the second lesson completes | Held tokens move to the educator. The educator's balance is 20 and the pupil's held tokens are 0 | US-12 |
| 21 | Pupil and educator | Rate each other (1 to 5) | The ratings are saved and the educator's rating shows in the search | US-17 |

## Order and timing

- **The first booking (steps 13 to 17) needs no waiting.** A dispute can be opened as soon as the lesson starts, so it takes about 2 to 3 minutes. After the refund the pupil has 10 tokens again and the slot of the educator is free, which is why the second booking in step 18 works. Two active bookings of one educator cannot overlap, and one booking holds all 10 tokens.
- **The second booking (steps 18 to 21)** needs about 20 minutes to complete. Show the restart while it runs and finish with its completion and the ratings.
- The whole demo takes about **25 to 30 minutes**. If there is less time, prepare a booking about 25 minutes before the demo so that it has completed, and show steps 20 and 21 on it.
- Rehearse it twice from a clean start (issue #228) and check the timing there.

## Who presents what

A proposal, to be agreed by the team in #228.

| Part | Steps | Presenter |
|---|---|---|
| Problem, requirements, stories | before step 1 | Product Owner |
| Architecture and its trade-offs | right after the requirements | Architect |
| Start, Docker, restart | 1, 19 | DevOps engineer |
| Sign-in, profile, listing, price, search | 2 to 12 | Product Owner |
| Booking, escrow, completion | 13 to 15, 18, 20 | Implementation engineer |
| Dispute and administrator | 16, 17 | Architect |
| Interface and ratings | 21 | Scrum Master |
| Tests and quality | after step 21 | QA engineer |

## Backup plan

- **GitHub sign-in fails:** switch to the demo mode (`docker-compose.demo.yml`) with the test accounts and say that the real sign-in needs an OAuth application registered at the provider.
- **Docker does not start:** use the second computer. As a last resort run the API and the web application without Docker (`npm run start:dev` in `backend` and `npm run dev` in `web`); the data is then kept in memory only.
- **The lesson takes too long to complete:** prepare one booking about 25 minutes before the demo, so a completed lesson is already there for steps 20 and 21.
- **The video service is not reachable:** the booking and the tokens are not affected (BR-11); show the generated link only.

## Notes for the demo

- The lesson price is 10 so that the pupil's welcome grant (10 tokens) covers it exactly.
- Price indicator rule (PO decision, issue #115): within 10% of the average is AROUND_AVERAGE, below is BELOW_AVERAGE, above is ABOVE_AVERAGE.
- Default suggested price when no listings exist is 10 tokens (PO decision, issue #113).
- Known limits to name if asked: Google sign-in is not included (GitHub only), one time zone for the availability, two bookings of one educator at overlapping times can both pass in a rare race, the messaging screen is not built (US-20 has the API only), and there is no audit log screen.
