# Presentation outline

1. **The problem**. Students have different skills and limited budgets. Introduce Maya and Leo.
2. **The solution**. Exchange time across a community. Explain why direct barter is optional.
3. **Requirements**. Show the member, teacher and learner roles in the use-case diagram.
4. **Architecture**. Follow one browser request through Express and SQLite.
5. **Discovery**. Explain both halves of the score using the seeded profiles.
6. **Integrity**. Walk through the lesson sequence, reservation and unique transfer.
7. **Live demonstration**. Use the steps below in two browser contexts.
8. **Evidence and limitations**. Present the actual test output. Discuss trust, polling, disputes and future pagination.

## Live demonstration (about six minutes)

Use a freshly seeded installation for the exact starting balances. Seeding again preserves earlier transactions. On a used database show the changes relative to the existing totals. Run npm run dev and open the printed URL in a normal and a private window.

1. Show the landing page. In the normal window sign in as maya@demo.test and in the private window as leo@demo.test, both with LearnTogether24! as the password.
2. Show Maya's two available credits. Open Profile, edit the bio, save and reload. Leave the skills unchanged.
3. Open Discover, choose Music and search for Leo Park. Maya wants Guitar and Leo wants Photography. Each offers the other's goal, giving 100%.
4. Open Leo's profile and select Message. Send a greeting. Open Messages as Leo and reply. Watch the reply appear in Maya's conversation without reloading.
5. Follow the profile link from Maya's chat. Select Guitar, a future local date and 0.5 h. Send the request. Show 1.5 available and 0.5 reserved on Maya's dashboard.
6. Open Exchanges as Leo and accept. For the demonstration, agree that a practice session finished early. Confirm on one side and show that settlement still awaits the partner. Confirm on the other side. Return to each Dashboard. Maya has 1.5 credits and Leo 2.5.
7. In Exchanges choose five stars and enter specific feedback. Submit once. Open Leo's Profile to read it. Show that Maya sees a reviewed label and Leo can submit an independent review.
8. Optionally request another session and reject as Leo or cancel as Maya. Show the reservation released. Log out and show that private routes require authentication.

Keep npm test output ready to explain the third-party authorization and concurrent confirmation cases without changing demonstration records.
