# SkillSwap — Final stabilization audit

17 December 2026 · Local development branch · Baseline commit `4138ceb`

## Decision

Ready for a supervised university presentation. The earlier audit scored 95.45% because the booking form displayed 1.5 available credits after a rejection even though the API reported 2. That regression is now covered by a browser test with simultaneous sessions and an open booking form. All 11 original areas have implementation and test evidence for their core behavior. No percentage of exhaustive coverage or public deployment readiness is claimed.

The review used the original proposal, PROJECT_PLAN.md, the baseline audit, the implementation and reproducible tests. Existing visual styles, routes and the React/Express/SQLite architecture were retained. The main database was not used for test writes. No deployment, remote repository or hosted database was involved.

## Evidence

| Check | Observed result |
| --- | --- |
| Isolated dependency install | npm ci completed from the existing lock file in a new project directory. 106 packages installed, local Node 24.24.0. No dependency changes. |
| npm test | 17 passed, 0 failed, 0 cancelled, 0 skipped, 0 todo. One parent integration test and 16 subtests. |
| npm run build | Successful. Vite transformed 2,235 modules. Two non-blocking Lucide module directive warnings. JS 245.63 kB, 77.13 kB gzip. |
| npm run test:ui | One production Chrome scenario passed, zero failed. Main windows at 1280×850 and 375×850, plus simultaneous account tabs. |
| TEST_DEV=1 npm run test:ui | One development Chrome scenario passed, zero failed, after the WebSocket port fix. |
| Isolated demo smoke check | Confirmed fresh database selection, separate cookie, HTML served, both logins, 100% match, elapsed accepted lesson, 0.5-credit hold and two-party settlement to 1.5 and 2.5 credits. |
| Responsive and accessibility checks | Seven screens × five widths = 35 successful overflow checks per passing browser run. Checked labelled controls, English page language, one main landmark and initial Tab navigation. |

The existing npm offline cache lacked a platform-specific Node binary. A retry with the npm registry and a private cache under SkillSwap succeeded. npm warned about package lifecycle script approvals. The clean installation ran the 17-test suite, production build and browser workflow successfully. A later change attached Vite's WebSocket to the Express listener after a development port conflict. The demo check then passed without that conflict. No new runtime package was added. The first expanded Chrome run needed explicit Playwright contexts to support multiple tabs. The test harness was corrected before counting the final successful runs.

### Original proposal coverage

| Area | Status | Direct evidence |
| --- | --- | --- |
| Registration, login and logout | Fully implemented and tested | Invalid password refused, duplicate email blocked, session restored across restart, logout invalidated access. Browser registration succeeded. |
| Profiles and skill selection | Fully implemented and tested | Edited both skill lists, reloaded saved data, rejected invalid transactions, preserved dirty drafts and blocked stale writes. Existing-schema upgrade preserved a saved bio. |
| Skill search and category filters | Fully implemented and tested | Name and skill searches, Music filter, literal no-result query, dotted and dotless I, decomposed accents, Işık Öztürk and Bağlama. |
| Match percentages | Fully implemented and tested | Reciprocal 100% and one-way 50% asserted. Results sort by score then user ID. |
| Private messaging | Fully implemented and tested | Other browser received the message automatically. Server ignored a forged sender, denied third-account visibility and retained the message across restart. |
| Lesson lifecycle | Fully implemented and tested | Request, accept, reject, cancel, rejection of completion before and during a lesson, both confirmations, pending expiry and accepted expiry with zero or one confirmation. |
| Time Credits | Fully implemented and tested | Insufficient funds refused, rejection and cancellation restored open booking availability, partner dashboard reflected settlement. Simultaneous final requests returned 200 and 409 with one ledger entry. |
| Ratings and feedback | Fully implemented and tested | Both participants reviewed once. Invalid stars, nonparticipant, early, expired and duplicate submissions refused. Feedback visible on profile. |
| Persistence | Fully implemented and tested | SQLite restart checks, repeated seed, migration and credit ledger assertions. No backup restore or crash simulation. |
| Responsive design | Fully implemented and tested | Landing, dashboard, discover, member booking, messages, exchanges and profile at 320, 375, 768, 961 and 1280 px. |
| Local server authorization and security | Fully implemented and tested | Unauthenticated and expired sessions, third parties, wrong role, foreign origin, matching origin, cookie flags and shared rate limit. No independent penetration test. |

These ratings refer to the specified local acceptance paths. Browser assertions are checks within one scenario, not separate test cases. The tests use disposable databases. To exercise long deadlines, tests/helpers.js adjusts only the start timestamp of isolated fixtures. The application uses the server clock. The demonstration seeds an already-ended lesson and has no completion override.

## Findings and implementation

1. **Account synchronization.** client/main.jsx refreshes the account on navigation, window focus, after actions and every 2.5 seconds while signed in and idle. Requests and dashboards share that state. The regression scenario watches a second booking tab change from 2 to 1.5, back to 2 on rejection, and repeat after cancellation. A teacher dashboard already open at 2 updates to 2.5 after the learner finishes. The server rechecks availability inside the reservation transaction.
2. **Timing and abandonment.** server.js uses start plus 30 minutes per unit. The server rejects completion before that instant. The UI receives ends, deadline and canComplete. Unanswered requests cancel at the start. Incomplete accepted lessons cancel exactly seven days after the scheduled end, including those with one confirmation. Reconciliation occurs on account or lesson access, including before transfers. Expiry releases reservations without debiting, paying or permitting reviews. A partner cannot unilaterally settle. Cancellation remains blocked after one confirmation until timeout.
3. **Stale drafts.** db.js adds a revision with default zero if absent. PUT /api/me compares the revision and increments it atomically with both skill lists. A stale or missing revision returns 409. An edited draft remains visible with a conflict warning and a deliberate discard-and-reload action. The normal application performs the migration on next startup.
4. **Search.** A deterministic SQLite function folds Unicode compatibility forms, lowercase, combining marks and dotless Turkish ı on both sides of substring searches. This supports ISIK and Işık, preserving displayed spellings. It can also merge distinct terms. Category filtering remains independent. Matching uses exact case-insensitive names, not fuzzy search keys.
5. **Accessibility.** Explicit labels for search, message entry and feedback, named removal actions, current navigation state, a conversation log, a polite availability announcement and a separate notification status container preserve the visual styling. The checks do not measure every focus path, contrast, local clipping, zoom behavior or screen reader experience.
6. **Demonstration isolation.** npm run demo uses a separate cookie, local port 5174 by default and a fresh data/demo-* folder every launch. It creates the same 20 fictional profiles and an accepted historical Guitar exchange between Maya and Leo. Seeding the persistent application remains idempotent.

## Architecture and database

React and React DOM 19.3.1, JavaScript JSX, Tailwind CSS 4.3.5, Lucide React 1.93.0 and Vite 7.3.8 serve the hash-routed interface. Express 5.3.0 provides same-origin REST under /api. Project-local Node 24.24.0 uses built-in crypto and node:sqlite. Tests use the Node runner and Playwright Core 1.66.0 with installed Chrome. The baseline SQLite version was 3.54.1.

| Table | Relationships and guarantees |
| --- | --- |
| users | Unique email, salted password hash, nonnegative integer units and profile revision. |
| sessions | Token digest and expiry reference one user. |
| skills | User, teaching or learning role and name form the key. Each skill has a category. |
| messages | Distinct sender and recipient reference users. |
| lessons | Learner and teacher reference users. Skill, start, cost, state and two confirmation flags are stored. |
| transfers | Lesson is the primary and foreign key. Parties and cost come from the completed lesson. |
| reviews | Lesson and reviewer form the key. Reviewer and target reference users. |

The earlier read-only database snapshot contained 21 accounts including 20 demo emails, 62 skills, one session and zero messages, lessons, transfers or reviews. It passed integrity_check and had zero foreign-key violations. Those are historical counts. This stabilization used isolated fixtures instead of changing the current records.

Each direction contributes 50 times the fraction of wanted skills offered by the partner, or zero for no wants. The result is rounded. New users have four half-hour units, equal to two credits. Pending and accepted learner commitments reduce availability. A unique transfer, guarded debit, matching credit and completion state commit together under BEGIN IMMEDIATE. A failed transaction rolls back.

Security controls include asynchronous salted scrypt, timing-safe verification, random session tokens stored as digests, seven-day HttpOnly SameSite Strict cookies, parameterized SQL, field limits, JSON and supplied-origin validation. Authentication throttling permits 30 attempts per IP per minute. The application binds to loopback. HTTP cookies are marked Secure only on HTTPS.

## Run and present

From the project root use npm install on a fresh machine. Run npm run demo and open http://127.0.0.1:5174 in normal and private windows. Use maya@demo.test and leo@demo.test with LearnTogether24! for both. The older accepted lesson is ready to confirm. Create a future booking separately to show acceptance and cancellation. For persistent use run npm run seed if desired, then npm run dev on port 5173. Production serving uses npm run build followed by npm start.

[README.md](README.md) documents setup and REST. [PROJECT_PLAN.md](PROJECT_PLAN.md) and [PROGRESS.md](PROGRESS.md) record phases and findings. [DESIGN.md](DESIGN.md) provides requirements, architecture, ER, use cases, sequences and lesson state diagrams. [DEMO.md](DEMO.md) gives the presentation outline and timed walkthrough. Diagram source was checked without rendering. No slide deck was generated.

## Remaining limitations in priority order

1. Timeout prevents indefinite holds but cannot determine attendance or adjudicate disputes. A teacher may go unpaid if the learner never confirms. Inactive records are reconciled on access, not by a scheduled job.
2. Before any public use, address shared demo access, verified identity, recovery, transport security, backups and abuse prevention. Authentication throttling is per process and registration reveals duplicate emails.
3. Background polling may be delayed by browsers. SQLite operations are synchronous. Lists and conversation histories are unpaginated. No load or multi-server test was performed.
4. Additional real-device, browser, screen reader and visual contrast checks would improve confidence. Only local Chrome was automated. No total code coverage percentage is asserted.
