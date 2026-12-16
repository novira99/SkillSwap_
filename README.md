# SkillSwap – A Platform for Exchanging Skills Without Money

A local university project where students teach one another, earn time credits and spend them with any partner. No external database or API keys are required.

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
| GET /me | Profile, email, units, held units, category options |
| PUT /me | name, bio, teach and learn arrays of {name, category}, up to 12 each |
| GET /users?q=Guitar&category=Music | Other members ordered by match, then ID |
| GET /users/:id | Public profile with feedback |
| GET /threads | Conversation partners by latest activity |
| GET /messages/:peer | Only messages between caller and peer |
| POST /messages/:peer | body of 1–1500 trimmed characters |
| GET /lessons | Caller's lessons with partner name and own rating |
| POST /lessons | teacher ID, offered skill, future starts timestamp, units from 1 to 8 |
| POST /lessons/:id/:action | accept, reject, cancel or complete |
| POST /lessons/:id/review | Integer stars 1–5 and feedback of 1–600 trimmed characters |

## Matching and accounting

Search checks a literal substring of names and either skill list. Category independently filters what a partner teaches. For each direction divide the number of wanted skills offered by the other person by total wanted skills. Empty lists contribute zero. Skill names are trimmed, whitespace collapsed and compared case-insensitively. Round 50 times the sum of both fractions. A partner covering half your goals while you cover all of theirs scores 75%. Categories do not change this score.

Each member starts with four half-hour units (2 credits). A request reserves its cost by counting pending and accepted units against availability. One hour costs one credit. Teachers accept or reject pending requests. Learners may cancel pending requests and either party may cancel an accepted lesson before either confirms. Rejection or cancellation releases the reservation. Both parties attest that the lesson took place. The second confirmation inserts a unique transfer, conditionally debits the learner, credits the teacher and closes the lesson in one BEGIN IMMEDIATE transaction. Any failure rolls back. The same write lock serializes reservation checks. Only completed participants can each review once.

## Scope and limitations

Local single-server teaching project. Plain HTTP is restricted to loopback. No password recovery, email verification, moderation or dispute resolution. Completion relies on mutual trust and can occur before the scheduled time. A single confirmation locks cancellation and credits until the other party confirms. Sessions expire after seven days. Inbox and lesson updates use polling. Lists are unpaginated, directory profiles use multiple queries and SQLite operations are synchronous. SQLite lower() search is mainly ASCII. Demo throttling is process-local and shared by localhost clients. No public hosting or load testing was performed.

## Recorded verification

Under project-local Node 24.24.0, npm test reported 7 passes and 0 failures (one parent and six subtests). npm run build succeeded with Vite 7.3.8. Two Lucide React module directives were ignored by the bundler. The Chrome workflow passed against both Vite development middleware and the production build, with a desktop learner at 1280 px and a mobile-width teacher at 375 px. It covered sign-in, reload, search, chat polling, booking, settlement, reviews, logout, registration and profile persistence. See [progress and fixes](PROGRESS.md).
