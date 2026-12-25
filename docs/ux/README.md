# UI/UX Designs & Screen Exports

This directory contains the final web application screenshots, Sprint 2 Figma prototype exports, and user-flow diagrams for **paresedu** (Token Learning Platform).

## Design Approach (Final vs. Sprint 2 Prototype)

- **Sprint 2 Prototype (Figma):** The Figma file below is kept as the **Sprint 2 interactive prototype** and does not change.
- **Final Web Design (`web/`):** The final UI design was built directly in the Vite + React application (`web/`, issue `#237`) using a shared design system (`web/src/index.css`), consistent loading/empty/error states, keyboard accessibility, and responsive layouts verified across desktop (1280px), tablet (768px), and mobile (375px / 320px) widths without horizontal scrolling (NFR-12).

## Final Web Application Screenshots

| # | Screen | Preview | User Stories Served |
|---|---|---|---|
| 1 | **Sign-In** | ![Final Sign-In](final/01-sign-in.png) | **US-01** (OAuth sign-in), **US-03** (Welcome balance notice) |
| 2 | **My Profile & Availability** | ![Final Profile](final/02-profile.png) | **US-02** (Skills, interests, weekly availability) |
| 3 | **Wallet & Escrow Ledger** | ![Final Wallet](final/03-wallet.png) | **US-04** (Available & held tokens), **US-05** (Transaction history) |
| 4 | **Lesson Search** | ![Final Lesson Search](final/04-lesson-search.png) | **US-08** (Filters, availability search, price indicators) |
| 5 | **Lesson Detail & Booking** | ![Final Lesson Detail](final/05-lesson-detail.png) | **US-09** (Fixed listing price, slot request) |
| 6 | **Create Lesson** | ![Final Create Lesson](final/06-create-lesson.png) | **US-06** (±50% price guidance), **US-07** (Publish listing) |
| 7 | **My Bookings** | ![Final My Bookings](final/07-my-bookings.png) | **US-10**, **US-11**, **US-12**, **US-15** (Join lesson), **US-17** (Ratings) |
| 8 | **Open Dispute** | ![Final Dispute Form](final/08-dispute.png) | **US-13** (Dispute submission within 24h window) |
| 9 | **Admin Disputes** | ![Final Admin Panel](final/09-admin-panel.png) | **US-14** (Dispute queue & resolution controls) |

### Mobile Views (375px Width)

| Screen | Preview |
|---|---|
| **Lesson Search (Mobile)** | ![Mobile Lesson Search](final/mobile-lesson-search.png) |
| **My Profile (Mobile)** | ![Mobile Profile](final/mobile-profile.png) |

## Sprint 2 Figma Prototype (Historical Reference)

- **Figma Design & Interactive Prototype (Sprint 2):** <https://www.figma.com/design/WtbF65PsIM1vaXk9eADdyM/Token-Learning-Platform---Sprint-2-UI>
- **User Flows & Prototype Notes:** [user-flows.md](user-flows.md), [figma-prototypes.md](figma-prototypes.md)

| # | Screen | Sprint 2 Export | Description |
|---|---|---|---|
| 1 | **Sign-In & Welcome Balance** | ![Sign-In](01-sign-in.png) | Sprint 2 OAuth sign-in mockup with `WELCOME_GRANT` notice. |
| 2 | **User Profile** | ![Profile](02-profile.png) | Sprint 2 profile mockup with skills, interests, and availability. |
| 3 | **Wallet & Transaction History** | ![Wallet](03-wallet.png) | Sprint 2 wallet balance and ledger mockup. |
| 4 | **Lesson Search** | ![Lesson Search](04-lesson-search.png) | Sprint 2 searchable catalog mockup with price indicators. |
| 5 | **Lesson Detail & Booking** | ![Lesson Detail](05-lesson-detail.png) | Sprint 2 lesson detail and booking request mockup. |
| 6 | **Create Lesson** | ![Create Lesson](06-create-lesson.png) | Sprint 2 educator listing creation mockup with ±50% guidance. |
| 7 | **My Bookings** | ![My Bookings](07-my-bookings.png) | Sprint 2 participant booking lifecycle dashboard mockup. |
| 8 | **Dispute Submission** | ![Dispute](08-dispute.png) | Sprint 2 pupil dispute form mockup. |
| 9 | **Admin Panel** | ![Admin Panel](09-admin-panel.png) | Sprint 2 administrative dispute resolution mockup. |
