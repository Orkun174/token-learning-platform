# Sprint 3 Demo Scenario

Owner: Product Owner. This scenario walks through the nine Must user stories (US-01, US-03, US-04, US-06, US-07, US-08, US-09, US-10, US-12) in one story, from sign-in to payment.

## Characters

| Role | Account | Balance before first sign-in |
|---|---|---|
| Educator | Google or GitHub account A | none |
| Pupil | Google or GitHub account B | none |

## Steps

| # | Actor | Action | Expected result | Story |
|---|---|---|---|---|
| 1 | Educator | Signs in with a Google or GitHub account | A session is created and the first sign-in is marked as new | US-01 |
| 2 | Educator | Opens the wallet | Balance is 10 tokens (welcome grant), 0 held in escrow | US-03, US-04 |
| 3 | Educator | Asks for a suggested price for subject "Python", level BEGINNER | With no listings yet: suggested price 10, allowed range 5 to 15 | US-06 |
| 4 | Educator | Tries to publish the lesson at 20 tokens | Rejected with 400 PRICE_OUT_OF_RANGE | US-07 |
| 5 | Educator | Publishes the lesson at 10 tokens | Listing is created with the suggested price and the indicator AROUND_AVERAGE | US-07 |
| 6 | Pupil | Signs in with account B | Welcome grant of 10 tokens, balance 10 | US-01, US-03 |
| 7 | Pupil | Searches "Python" with a maximum price of 15 | The educator's lesson appears with the indicator AROUND_AVERAGE | US-08 |
| 8 | Pupil | Searches "Python" with a maximum price of 5 | Empty list, no error | US-08 |
| 9 | Pupil | Requests a slot for the educator's lesson | Booking is created as PENDING. The pupil does not choose the price, the server sets it to 10 | US-09 |
| 10 | Educator | Confirms the booking | Status CONFIRMED. The pupil's balance drops from 10 to 0 and 10 tokens are held in escrow | US-10 |
| 11 | Pupil | Checks the wallet | Balance 0, held tokens 10 | US-04 |
| 12 | System | 24 hours after the lesson end time, the lesson completes | Held tokens move to the educator. The educator's balance is 20 and the pupil's held tokens are 0 | US-12 |

## Notes for the demo

- The lesson price is 10 so that the pupil's welcome grant (10 tokens) covers it exactly.
- Step 12 waits for the dispute window after the lesson end, 24 hours by default. For the demo, shorten it in `.env` before `docker compose up -d`:

  ```dotenv
  DISPUTE_WINDOW_HOURS=0.05
  AUTO_COMPLETE_INTERVAL_SECONDS=10
  ```

  `0.05` hours is 3 minutes, and the completion job checks every 10 seconds. Book a 15-minute lesson that starts in 2 minutes; about 20 minutes later step 12 has happened. Start this booking at the beginning of the demo and show step 12 at the end. Set the window back to `24` afterwards.
- Price indicator rule (PO decision, issue #115): within 10% of the average is AROUND_AVERAGE, below is BELOW_AVERAGE, above is ABOVE_AVERAGE.
- Default suggested price when no listings exist is 10 tokens (PO decision, issue #113).
