# Progress

## Initial development history

1. Setup underway. Empty directory initialized on development. Host Node 26, targeting local Node 24.
Remaining stages follow PROJECT_PLAN.md. Tests pending.
Stages 1–3 implemented. SQLite WAL, expiring opaque sessions, scrypt and transactional profile writes. Seed and workflow checks pending. Next stages 4–10.
4. Navigation, public pages, dashboard and profile components in place. Shared styles and connected feature views in progress. Seed command succeeded under Node 24.
5. SQL directory and equal-weight directional matching added. Next messaging, lessons, reviews and verification.
6. Session-scoped threads and two-second message refresh implemented. Authorization tests pending.
7. Lesson transitions, reserved availability and atomic transfer ledger implemented. Next reviews and integration.
8. Completed-participant reviews implemented. Verification, fixes and documentation remain.
9. First integration run failed because the test client serialized null as a GET body. Corrected request construction. First Vite build passed with Lucide directive warnings.
9–10. API tests passed after helper fix. Browser run revealed stale teacher reviews when opening Profile after the other party posted feedback. Refreshing account on Profile and Dashboard entry, moving notifications away from navigation. Retest pending.
Production browser retest passed. Development test then found Vite resolves allowed paths relative to client. Changed to . and ../node_modules to keep server and data private.

## Original implementation verification

- Stages 1–10 complete. Local Node 24.24.0. Seed repeated on isolated storage and produced 20 users.
- npm test passed 7/7 including the parent test. Six subtests cover authentication and profile rollback, matching, message persistence and privacy, lesson permissions and reservations, concurrent settlement and review eligibility.
- npm run build succeeded. Vite ignored two Lucide use-client directives. No build errors.
- TEST_DEV=1 npm run test:ui and production npm run test:ui passed after fixes. Chrome contexts used 1280 and 375 pixel widths. The teacher saw feedback, both balances updated, and registration and profile reload passed.
- Requirements, diagrams, presentation outline, walkthrough and README completed. No implementation blockers remain. Review and merge are left to the project owner.
- Known limits include trust-based completion, no dispute handling, local-only HTTP, unpaginated queries and polling. Browser automation checked selected viewport widths and workflow states, not every browser or device. Diagrams are provided as source and were not rendered.

## Final stabilization and QA — 17 December 2026

- Reproduced audit case now covered by an open booking tab and direct navigation. Account state updates on route changes, focus, mutation and a 2.5-second timer. Confirmed both rejection and cancellation release funds, and completion updates the other account's dashboard.
- Enforced scheduled end on the server. Unanswered requests expire at start. Accepted lessons with fewer than two confirmations expire seven days after end, without transfer or review eligibility. Tests simulate time only on isolated database rows.
- Added additive profile revision migration, conflict rejection and visible draft recovery. Added Unicode substring search including Turkish case and accent variants. Improved accessible labels and status announcements without replacing the layout or styles.
- Added npm run demo with independent storage, cookie and port. Verified fictional pair, score, elapsed lesson, hold and settlement through HTTP. Initial Vite WebSocket port conflict resolved by sharing the HTTP server. Recheck passed without the conflict.
- Clean installation in a temporary project copy succeeded with npm ci after offline cache lacked the Node platform package. Build, API and production Chrome tests passed there. Multi-tab Chrome automation initially required new browser contexts. Corrected test harness and repeated checks.
- Final main checkout results under local Node 24.24.0: npm test 17 passed and 0 failed including one parent. npm run build passed with two Lucide directive warnings. Production and development Chrome each passed one scenario and failed zero. Each run checked seven pages across five widths, basic labels, language, a main landmark and initial keyboard navigation.
- No outstanding reproduced defect in the requested stabilization paths. Local scope remains. Expiry cannot establish attendance, polling may lag, and accessibility checks are limited to the recorded assertions. See FINAL_AUDIT.md for remaining risks. Merge and presentation rehearsal remain with the project owner.
