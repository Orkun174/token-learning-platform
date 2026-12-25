# Stakeholder Validation

Owner: Product Owner. Record for [#231](https://github.com/Orkun174/token-learning-platform/issues/231): people outside the team try the product, and their feedback is written down with the date. Testers are not named.

## Session 1

- **Date:** December 22, 2026
- **Tester:** third-year computer engineering student, not a team member
- **Run by:** Product Owner
- **Version:** the application before the changes of [#296](https://github.com/Orkun174/token-learning-platform/pull/296)
- **Setup:** demo mode on the Product Owner's Mac

### Tasks

1. Look at the first screen and guess what the application is for.
2. Sign in as Demo Educator and find the number of tokens in the wallet.
3. Publish a lesson (Python, beginner, 60 minutes) and comment on the suggested price.
4. Sign out and sign in as Demo Pupil.
5. Search for a Python lesson, say whether the price is high or low, and request a booking.
6. Check what happened to the tokens after the request.

### Answers

The answers were given in Turkish and are translated here.

| Question | Answer |
|---|---|
| What is the application for? | "Like a peer-to-peer platform for giving lessons, where people learn from and teach each other." |
| Where did you get stuck? | "Finding the balance was a bit harder than the rest. After spending tokens on a lesson a pop-up would make more sense; I cannot tell that the money is gone. I liked that the tokens do not go to the other side at once when the educator accepts, but stay in escrow. That is safe." |
| Was paying with tokens clear? | "It was clear, but the price seemed high. Will the tokens run out after only one lesson?" |
| Was the price information useful? | "Yes. A token limit when creating a lesson is good, but 10 tokens for one lesson seems a bit much. If that is how it works, it is fine." |
| Would you use it? Score from 1 to 5 | "I would use it, the idea is very good. 3 out of 5: I did not like the interface much, the profile part with the bio is a bit ugly." |
| What would you change? | "A place to message and bargain about the price, or to send a price offer, would be nice, as in the second-hand marketplace app Dolap. The profile part of the interface looks bad. Overall it is a nice project. After the tokens go, something like a cart with a confirmation, or a pop-up, would be better." |

### Decisions of the Product Owner

| Feedback | Decision |
|---|---|
| No message after requesting a booking | Accepted: [#295](https://github.com/Orkun174/token-learning-platform/issues/295), done in [#296](https://github.com/Orkun174/token-learning-platform/pull/296) |
| The balance is hard to find | Accepted: the balance is shown in the top bar ([#296](https://github.com/Orkun174/token-learning-platform/pull/296)) |
| The profile screen looks bad | Not changed for this release; kept as future work |
| 10 tokens for one lesson is high | Not changed: the default price matches the welcome grant ([#113](https://github.com/Orkun174/token-learning-platform/issues/113)) |
| Messaging and price offers | Future work: US-20 ([#129](https://github.com/Orkun174/token-learning-platform/issues/129)) has an API only, and price offers are not in scope |

[#295](https://github.com/Orkun174/token-learning-platform/issues/295) also has two items from the Product Owner's own check. They are not part of this tester's feedback.

## Session 2

- **Date:** December 22, 2026
- **Tester:** university student, not a team member
- **Run by:** Scrum Master
- **Version:** `develop` after [#296](https://github.com/Orkun174/token-learning-platform/pull/296)
- **Setup:** local demo mode (in-memory API and Vite dev server)

### Tasks (session 2)

The same six tasks as in session 1.

| Task | Result |
|---|---|
| 1. Guess what the application is for | "An application related to education." |
| 2. Sign in as Demo Educator and find the balance | Completed without difficulty |
| 3. Publish a lesson and comment on the suggested price | Completed without difficulty. "I don't know, I have no idea about tokens." |
| 4. Sign out and sign in as Demo Pupil | Completed without difficulty |
| 5. Search for a lesson, comment on the price and request a booking | Completed without difficulty. Found the price expensive |
| 6. Check the tokens after the request | "They are still there." |

### Answers (session 2)

The answers were given in Turkish and are translated here.

| Question | Answer |
|---|---|
| What is the application for? | "An application where you take lessons." |
| Where did you get stuck? | "It has a simple UI, I didn't get stuck." |
| Was paying with tokens clear? | "Yes." |
| Was the price information useful? | "It was nice." |
| Would you use it? Score from 1 to 5 | "I would use it, 4/5." |
| What would you change? | "I would add buying tokens with money and a review system." |

### Decisions of the Product Owner (session 2)

| Feedback | Decision |
|---|---|
| Buying tokens with money | Not accepted: out of scope in the SRS, a token has no monetary value |
| A review system | Already in the product: after a completed lesson both sides rate each other from 1 to 5 with a comment (US-17). The tasks did not reach a completed lesson |
| The price seemed high and the value of a token was unclear | Not changed for this release |
