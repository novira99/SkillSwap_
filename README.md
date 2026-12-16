# SkillSwap – A Platform for Exchanging Skills Without Money

A local university project where students teach one another, earn time credits and spend them with any partner. No external database or API keys are required.

## Presentation shortcut

After installing dependencies, run `npm run demo` and open http://127.0.0.1:5174 in normal and private windows. Each run creates a separate database in a new data/demo-* folder with the fictional accounts below and an accepted half-hour Guitar lesson that ended 30 minutes before initialization. It uses a separate session cookie and the same server rules. It never resets the main database. See [DEMO.md](DEMO.md) for exact balances and steps.

## Run locally

Use Node.js 24 with npm. The node dependency also provides a project-local Node 24 binary for npm scripts. From the project root run

```sh
npm install
npm run seed
npm run dev
```

Open http://127.0.0.1:5173 and keep the terminal open. Use the same hostname in both browsers. Set PORT to change the port. Skip seeding for a blank installation. Startup automatically creates data/skills.db and its tables. Stop the server with Ctrl+C before starting another on the same port.

| Fictional demo account | Email | Password |
| --- | --- | --- |
| Maya Chen, photography teacher | maya@demo.test | LearnTogether24! |
| Leo Park, guitar teacher | leo@demo.test | LearnTogether24! |

Seed before registering your own users. Repeating the seed skips existing emails and preserves edits, balances and history. Other fictional accounts have random passwords. Keep these public credentials on a local demo installation only.

## Build and verify

```sh
npm test
npm run build
npm run test:ui
npm start
```

The UI test requires installed Google Chrome and the production build. It uses Playwright Core, launches headless Chrome with two isolated contexts and needs no browser download. On macOS or Linux use `TEST_DEV=1 npm run test:ui` for development middleware. Both test suites start temporary loopback servers on free ports, create separate databases under data/ and clean up afterward. npm start serves dist and the same REST API.

## Architecture and storage

React hash routes in client/main.jsx render the views and use same-origin fetch. Tailwind utilities and custom responsive CSS live in client/style.css. Express in server.js runs Vite middleware in development and serves static files in production. db.js initializes Node's built-in SQLite driver, WAL, foreign keys, constraints and lookup indexes. SQL values use bound parameters. The completion flag column is selected from two server constants.

Users store an integer balance. Skills belong to users with a teaching or learning role. Sessions store token digests and expiry. Each message references its sender and recipient. Lessons snapshot skill, scheduled instant in epoch milliseconds, participants and cost. The transfer ledger references one immutable completed lesson for its amount and parties. Reviews identify the lesson, author and other participant. See [requirements and diagrams](DESIGN.md) and [presentation and walkthrough](DEMO.md).

Passwords use asynchronous scrypt with a random 16-byte salt and timing-safe comparison. Seven-day session cookies contain random 256-bit tokens with HttpOnly and SameSite Strict. Secure is set on HTTPS. Login rotates the session and logout deletes it. The local server restricts hostnames, checks supplied origins on writes, requires JSON, limits request size and throttles authentication attempts per IP. Public profiles exclude balances, passwords and email. Only the current user's conversations and lessons are queried.

## REST reference

Prefix paths with /api. Send JSON objects for writes, including {} for actions. Except register and login, all endpoints require the session cookie. Success returns JSON with 200 or 201. Errors return an error string and 400 for malformed input, 401 for failed authentication, 403 for forbidden actions, 404 for inaccessible or missing resources, 409 for conflicts or 429 for throttling.

| Method and path | Input or result |
| --- | --- |
| POST /register | name, email, password (8–128 characters), signs in |
| POST /login, POST /logout | email and password to log in, empty object to log out |
| GET /me | Profile, revision, email, units, held units, category options |
| PUT /me | current revision, name, bio, teach and learn arrays of {name, category}, up to 12 each |
| GET /users?q=Guitar&category=Music | Other members ordered by match, then ID |
| GET /users/:id | Public profile with feedback |
| GET /threads | Conversation partners by latest activity |
| GET /messages/:peer | Only messages between caller and peer |
| POST /messages/:peer | body of 1–1500 trimmed characters |
| GET /lessons | Caller's lessons with partner name, own rating, ends, deadline and canComplete |
| POST /lessons | teacher ID, offered skill, future starts timestamp, units from 1 to 8 |
| POST /lessons/:id/:action | accept, reject, cancel or complete |
| POST /lessons/:id/review | Integer stars 1–5 and feedback of 1–600 trimmed characters |

## Matching and accounting

Search compares normalized substrings of names and either skill list. A deterministic SQLite function uses Unicode NFKD normalization, lowercase, combining mark removal and dotless ı → i for both query and data. For example, ISIK finds Işık and baglama finds Bağlama. Display spelling stays intact. This broadens discovery and can conflate distinct names. Matching still uses the original case-insensitive skill names. Category independently filters what a partner teaches. For each direction divide the number of wanted skills offered by the other person by total wanted skills. Empty lists contribute zero. Skill names are trimmed, whitespace collapsed and compared case-insensitively. Round 50 times the sum of both fractions. A partner covering half your goals while you cover all of theirs scores 75%. Categories do not change this score.

Each member starts with four half-hour units (2 credits). A request reserves its cost by counting pending and accepted units against availability. One hour costs one credit. Teachers accept or reject pending requests. Learners may cancel pending requests and either party may cancel an accepted lesson before either confirms. Rejection or cancellation releases the reservation. An unanswered request expires at the scheduled start. Completion opens at the scheduled end (start plus duration). Both parties must attest within seven days of the end. After the first confirmation, manual cancellation is disabled. At the deadline an incomplete exchange becomes cancelled, releasing the reservation without payment or review eligibility. The server evaluates expiry on account and lesson access, including before settlement. No background worker is needed. The second confirmation inserts a unique transfer, conditionally debits the learner, credits the teacher and closes the lesson in one BEGIN IMMEDIATE transaction. Any failure rolls back. The same write lock serializes reservation checks. Only completed participants can each review once.

## Synchronization and existing databases

The account refreshes on navigation, focus, after mutations and approximately every 2.5 seconds while signed in. Booking and dashboard values use the same account snapshot. Timers may slow in inactive tabs. The API always checks current funds inside the reservation transaction.

The first launch adds a revision number to existing users without replacing rows. Save the revision from GET /api/me with PUT /api/me. The server returns 409 for a missing or outdated revision. An open edited draft stays visible on conflict. Copy edits you need before choosing **Discard draft and reload**, then reapply them to the latest profile.

## Scope and limitations

This is a local single-server project. HTTP binds to loopback. There is no verified email ownership, recovery flow, moderation or human dispute arbitration. The clock enforces timing. Attendance still depends on both participants. Expiry can leave a teacher unpaid if the partner never confirms. Inactive records are reconciled on access. Sessions expire after seven days. Lists are unpaginated and SQLite operations are synchronous. A process-local authentication limit is shared by localhost clients. No public hosting or load tests were performed.

## Verification

The final run passed 17 Node tests (one parent and 16 subtests), with zero failures. Production and development Chrome each passed one workflow with 35 width checks. The production build succeeded with two non-blocking Lucide warnings. A clean npm ci installation was verified in an isolated copy. See [FINAL_AUDIT.md](FINAL_AUDIT.md) for results and coverage limits. The integration suite covers schema upgrade, authentication controls, profile conflicts, search, messaging, reservations, elapsed time, abandoned confirmations, atomic settlement and reviews. The Chrome suite uses separate accounts and tabs, tests remote updates and checks widths and basic accessibility. Only isolated test databases have lesson timestamps adjusted to simulate elapsed time. The server has no early-completion override.
