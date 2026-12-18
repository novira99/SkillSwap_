# SkillSwap – A Platform for Exchanging Skills Without Money

A local university project where students teach one another, earn time credits and spend them with any partner. No external database or API keys are required.

**GitHub repository** [https://github.com/novira99/SkillSwap_](https://github.com/novira99/SkillSwap_)

## Final submission

Use the submitted source archive or the integrated `integration/final` checkout. The repository default branch may differ from the local submission. Extract the ZIP first. Open the folder containing package.json and package-lock.json. Install Node.js 24 with npm. Initial installation requires access to the npm registry. Only the optional browser tests require installed Google Chrome.

### Windows PowerShell

Open PowerShell in the extracted project folder. The .cmd suffix selects the Windows npm launcher without changing PowerShell execution policy.

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run demo
```

### macOS Terminal

Open Terminal in the extracted project folder.

```sh
node --version
npm --version
npm ci
npm run demo
```

Both platforms use the same npm scripts. Use `npm.cmd` in place of `npm` for the remaining PowerShell commands. Run `npm ci` once in a fresh checkout. It replaces the installed dependencies from the lock file. The project also supports `npm install`.

### Presentation and persistent use

Keep the terminal open. Visit http://127.0.0.1:5174 in normal and private windows. The demo creates a fresh database under data/demo-* and a separate session cookie for every launch. Maya and Leo have an accepted half-hour lesson that already ended. See [the walkthrough](DEMO.md). Stop the server with Ctrl+C.

For persistent use, run the following commands in the same folder after installation. Skip the seed step to start with a blank database.

| Task | Windows PowerShell | macOS Terminal |
| --- | --- | --- |
| Add fictional accounts once | `npm.cmd run seed` | `npm run seed` |
| Start development | `npm.cmd run dev` | `npm run dev` |
| Run API, backend and matching tests | `npm.cmd test` | `npm test` |
| Build production files | `npm.cmd run build` | `npm run build` |
| Run Chrome tests after building | `npm.cmd run test:ui` | `npm run test:ui` |
| Start the production build | `npm.cmd start` | `npm start` |

Development and production both default to http://127.0.0.1:5173. Run one at a time. Check http://127.0.0.1:5173/api/health for a JSON response with status ok. To select another port before starting, use `$env:PORT = "8080"` in PowerShell or `export PORT=8080` in Terminal. Use the address printed by the server. Startup creates data/skills.db automatically for persistent use.

## Fictional credentials

| Fictional demo account | Email | Password |
| --- | --- | --- |
| Maya Chen, photography teacher | maya@demo.test | LearnTogether24! |
| Leo Park, guitar teacher | leo@demo.test | LearnTogether24! |

Seed before registering your own users. Repeating the seed skips existing emails and preserves edits, balances and history. Other fictional accounts have random passwords. Keep these public credentials on a local demo installation only.

## Using SkillSwap

Register or sign in. In Profile add categorized skills you teach and skills you want to learn. In Discover search for a name or skill, filter by teaching category and inspect the explanations on each card. Open a profile to message the partner and request a future lesson. Use Exchanges to accept, decline or cancel, then confirm completed lessons and leave a 1–5 star review with feedback. The Dashboard shows available and reserved credits.

## Build and verify

```sh
npm test
npm run build
npm run test:ui
npm start
```

The UI test requires installed Google Chrome and the production build. It uses Playwright Core, launches headless Chrome with two isolated contexts and needs no browser download. On macOS or Linux use `TEST_DEV=1 npm run test:ui` for development middleware. npm test runs tests/api.js, tests/backend.js and tests/matching.js. Use npm run test:backend for the backend subset. The API and browser suites use temporary loopback servers and disposable databases under data/. npm start serves dist and the same REST API.

## Architecture and storage

React hash routes in client/main.jsx render the views and use same-origin fetch. Tailwind utilities and custom responsive CSS live in client/style.css. Express in server.js runs Vite middleware in development and serves static files in production. db.js initializes Node's built-in SQLite driver, WAL, foreign keys, constraints and lookup indexes. SQL values use bound parameters. The completion flag column is selected from two server constants.

Users store an integer balance. Skills belong to users with a teaching or learning role. Sessions store token digests and expiry. Each message references its sender and recipient. Lessons snapshot skill, scheduled instant in epoch milliseconds, participants and cost. The transfer ledger references one immutable completed lesson for its amount and parties. Reviews identify the lesson, author and other participant. See [requirements and diagrams](DESIGN.md) and [presentation and walkthrough](DEMO.md).

Passwords use asynchronous scrypt with a random 16-byte salt and timing-safe comparison. Seven-day session cookies contain random 256-bit tokens with HttpOnly and SameSite Strict. Secure is set on HTTPS. Login rotates the session and logout deletes it. The local server restricts hostnames, checks supplied origins on writes, requires JSON, limits request size and throttles authentication attempts per IP. Public profiles exclude balances, passwords and email. Only the current user's conversations and lessons are queried.

## REST reference

Prefix paths with /api. Send JSON objects for writes, including {} for actions. Health, register and login are public. Other data endpoints require the session cookie. Success returns JSON with 200 or 201. Errors include error and code fields. Status codes include 400 for malformed input, 401 for failed authentication, 403 for forbidden actions, 404 for inaccessible or missing resources, 409 for conflicts, 413 for oversized bodies, 415 for unsupported media, 429 for throttling, 500 for internal failures and 503 for temporary unavailability.

| Method and path | Input or result |
| --- | --- |
| GET /health | Database read check with 200 or 503 |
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

Search compares normalized substrings of names and either skill list. A deterministic SQLite function uses Unicode NFKD normalization, lowercase, combining mark removal and dotless ı → i for both query and data. For example, ISIK finds Işık and baglama finds Bağlama. Display spelling stays intact. This broadens discovery and can conflate distinct names. Category independently filters what a partner teaches.

Matching uses complete normalized names with collapsed whitespace. Java does not match JavaScript. The percentage is the rounded fraction of the signed-in member’s learning goals the candidate can teach, multiplied by 100. One of two goals yields 50%. No goals yields 0%. Reverse matches appear separately on the card without changing the score. GET /api/users returns match and matchDetails, including youCanLearn and theyCanLearn. See [MATCHING.md](MATCHING.md).

Each member starts with four half-hour units (2 credits). A request reserves its cost by counting pending and accepted units against availability. One hour costs one credit. Teachers accept or reject pending requests. Learners may cancel pending requests and either party may cancel an accepted lesson before either confirms. Rejection or cancellation releases the reservation. An unanswered request expires at the scheduled start. Completion opens at the scheduled end (start plus duration). Both parties must attest within seven days of the end. After the first confirmation, manual cancellation is disabled. At the deadline an incomplete exchange becomes cancelled, releasing the reservation without payment or review eligibility. The server evaluates expiry on account and lesson access, including before settlement. No background worker is needed. The second confirmation inserts a unique transfer, conditionally debits the learner, credits the teacher and closes the lesson in one BEGIN IMMEDIATE transaction. Any failure rolls back. The same write lock serializes reservation checks. Only completed participants can each review once.

## Synchronization and existing databases

The account refreshes on navigation, focus, after mutations and approximately every 2.5 seconds while signed in. Booking and dashboard values use the same account snapshot. Timers may slow in inactive tabs. The API always checks current funds inside the reservation transaction.

The first launch adds a revision number to existing users without replacing rows. Save the revision from GET /api/me with PUT /api/me. The server returns 409 for a missing or outdated revision. An open edited draft stays visible on conflict. Copy edits you need before choosing **Discard draft and reload**, then reapply them to the latest profile.

## Production preparation

Run `npm ci` from the locked checkout, then `npm run build` and `npm start`. Serve the React build and API from one origin. The default production listener is local HTTP on 127.0.0.1:5173. Test readiness in the browser at http://127.0.0.1:5173/api/health. Expect HTTP 200 and `{"status":"ok"}` when SQLite is readable. Set environment variables in the shell or process manager. There is no automatic .env loader.

| Variable | Production configuration |
| --- | --- |
| HOST, PORT | Bind to 127.0.0.1 behind a local proxy. Use an external bind only on a private network with access restricted to the proxy. Set PORT to the internal listener port. |
| ALLOWED_ORIGINS | Comma-separated exact public origins, e.g. https://skills.example.test without trailing slash. No wildcards. External binding requires an explicit HTTPS list. |
| SECURE_COOKIES | Set true for HTTPS. The server rejects insecure external setups. Keep local HTTP defaults for local testing. |
| TRUSTED_PROXY_IP | Optional single trusted proxy IP for client IP handling. Keep unset unless the immediate proxy is trusted. |
| SKILLSWAP_DB | Writable persistent file, e.g. /var/lib/skillswap/skills.db outside the checkout. Local default is data/skills.db. |

Terminate TLS at the proxy, preserve the public Host header and replace untrusted forwarding headers. The Node listener uses HTTP. Do not expose it directly or seed public demo credentials in a real environment. Keep one application instance with local filesystem locking. Mount the entire persistent directory for SQLite, WAL and SHM files. Back up with SQLite’s online backup mechanism or stop the application and copy a consistent database. Verify restoration separately before hosting. See [BACKEND.md](BACKEND.md) for operational details.

## Scope and limitations

This is a local single-server project. HTTP binds to loopback by default. There is no verified email ownership, recovery flow, moderation or human dispute arbitration. The clock enforces timing. Attendance still depends on both participants. Expiry can leave a teacher unpaid if the partner never confirms. Inactive records are reconciled on access. Sessions expire after seven days. Lists are unpaginated and SQLite operations are synchronous. A process-local authentication limit is shared by localhost clients. No public hosting or load tests were performed.

## Verification

See [FINAL_INTEGRATION_REPORT.md](FINAL_INTEGRATION_REPORT.md) for the current results. [FINAL_AUDIT.md](FINAL_AUDIT.md) records the earlier baseline and its previous matching formula. The Chrome scenario covers keyboard navigation, form validation, failed-request recovery, matching explanations, messaging, lesson transitions and review display. Test fixtures simulate elapsed time only in isolated databases.

## Preparing a source-only submission

From the reviewed commit run `git archive --format=zip --prefix=SkillSwap/ -o SkillSwap-submission.zip HEAD` on either platform. This includes the tracked source and lock file and omits the local Git database, installed dependencies, generated files and untracked runtime data. Do not compress the entire working folder. An archive has no commit metadata. Publishing a Git repository exposes its historical author and committer metadata separately.
