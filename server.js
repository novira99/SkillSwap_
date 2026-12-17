import { readConfig } from "./backend-config.js";
import { createServer } from "node:http";
import express from "express";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const app = express(),
  api = express.Router();
const demo = process.argv.includes("--demo");
const production = process.argv.includes("--production");
const config = readConfig(process.env, { production, demo });
const { one, all, run, transaction, searchKey, databasePath } =
  await import("./db.js");
const cookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: config.secure,
  path: "/",
};
if (config.proxy) app.set("trust proxy", config.proxy);
const cookieName = demo ? "skillswap_demo" : "sid";
const cookiePattern = new RegExp(
  "(?:^|; *)" + cookieName + "=([a-f0-9]{64})(?:;|$)",
);
app.disable("x-powered-by");
const codes = {
  400: "INVALID_REQUEST",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  413: "BODY_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  503: "UNAVAILABLE",
};
function reject(res, status, error) {
  return res.status(status).json({ error, code: codes[status] });
}
class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw new ApiError(message, status);
}
const hosts = new Set(
  [...config.origins].map((origin) => new URL(origin).host),
);
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
  });
  const host = req.headers.host?.toLowerCase();
  const local = ["127.0.0.1", "localhost", "[::1]"].some(
    (name) =>
      host === name + ":" + req.socket.localPort ||
      (req.socket.localPort === 80 && host === name),
  );
  const health = req.path === "/api/health";
  if (!(hosts.size ? hosts.has(host) : local) && !(health && local))
    return reject(res, 403, "Host not allowed");
  next();
});
app.use("/api", api);
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.vary("Origin");
  const origin = req.headers.origin;
  if (origin) {
    check(
      config.origins.size
        ? config.origins.has(origin)
        : origin === "http://" + req.headers.host,
      "Origin not allowed",
      403,
    );
    res.set({
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
    });
  }
  if (req.method === "OPTIONS") {
    res.set({
      "Access-Control-Allow-Methods": "GET, HEAD, PUT, POST",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.sendStatus(204);
  }
  next();
});
// Readiness probe intentionally discloses no paths, record counts or session data.
api.get("/health", (req, res) => {
  try {
    one("SELECT id FROM users LIMIT 1");
    res.json({ status: "ok" });
  } catch {
    reject(res, 503, "Database unavailable");
  }
});
const readOnly = (req) => ["GET", "HEAD"].includes(req.method);
function clean(value, max, min = 1) {
  check(
    typeof value === "string" &&
      !value.includes("\0") &&
      value.trim().length >= min &&
      value.trim().length <= max,
    "Check field lengths",
  );
  return value.trim();
}
function id(value) {
  check(
    /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)),
  );
  return Number(value);
}
const digest = (t) => createHash("sha256").update(t).digest("hex");
api.use(
  (req, res, next) => {
    if (!readOnly(req))
      check(req.is("application/json"), "Expected application/json", 415);
    req.token = digest(req.headers.cookie?.match(cookiePattern)?.[1] || "");
    req.uid = one(
      "SELECT user FROM sessions WHERE token=? AND expires>?",
      req.token,
      Date.now(),
    )?.user;
    next();
  },
  express.json({ limit: "16kb" }),
);
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864,
  });
async function hash(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}
const categories = [
  "Technology",
  "Creative",
  "Languages",
  "Music",
  "Lifestyle",
  "Business",
];
function skills(user, kind) {
  return all(
    "SELECT name,category FROM skills WHERE user=? AND kind=? ORDER BY rowid",
    user,
    kind,
  );
}
function profile(user) {
  const person = one("SELECT id,name,bio FROM users WHERE id=?", user);
  check(person, "Member not found", 404);
  return {
    ...person,
    teach: skills(user, "teach"),
    learn: skills(user, "learn"),
    reviews: all(
      "SELECT stars,feedback,name FROM reviews JOIN users ON reviewer=users.id WHERE target=? ORDER BY lesson DESC",
      user,
    ),
  };
}
function me(user) {
  releaseExpired(Date.now());
  return {
    ...profile(user),
    ...one("SELECT email,units,revision FROM users WHERE id=?", user),
    held: one(
      "SELECT coalesce(sum(units),0) n FROM lessons WHERE learner=? AND status IN ('pending','accepted')",
      user,
    ).n,
    categories,
  };
}
function saveSkills(user, kind, list) {
  check(Array.isArray(list) && list.length <= 12, "Maximum 12 skills per list");
  run("DELETE FROM skills WHERE user=? AND kind=?", user, kind);
  const seen = new Set();
  for (const item of list) {
    const name = clean(item?.name, 40).replace(/\s+/g, " ");
    check(
      categories.includes(item.category) && !seen.has(name.toLowerCase()),
      "Choose a category and remove duplicate skills",
    );
    seen.add(name.toLowerCase());
    run("INSERT INTO skills VALUES(?,?,?,?)", user, kind, name, item.category);
  }
}
api.use((req, res, next) => {
  if (!readOnly(req))
    check(req.body && typeof req.body === "object" && !Array.isArray(req.body));
  next();
});
const attempts = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of attempts)
    if (entry.until <= now) attempts.delete(ip);
}, 60000).unref();
api.post(["/register", "/login"], async (req, res) => {
  const now = Date.now();
  let entry = attempts.get(req.ip);
  if (!entry || entry.until < now) {
    entry = { until: now + 60000, count: 0 };
    attempts.set(req.ip, entry);
  }
  if (++entry.count > 30) {
    res.set(
      "Retry-After",
      String(Math.max(1, Math.ceil((entry.until - now) / 1000))),
    );
    throw new ApiError("Try again in a minute", 429);
  }
  const email = clean(req.body?.email, 254).toLowerCase(),
    password = req.body.password;
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      typeof password === "string" &&
      password.length >= 8 &&
      password.length <= 128,
    "Use a valid email and an 8–128 character password",
  );
  // Do slow hashing outside the SQLite write lock.
  const registering = req.path.toLowerCase().replace(/\/$/, "") === "/register";
  let name, encoded, user;
  if (registering) {
    name = clean(req.body.name, 60);
    check(password.trim().length > 0, "Password cannot be blank");
    encoded = await hash(password);
  } else {
    const row = one("SELECT id,password FROM users WHERE email=?", email);
    const [salt, key] = (row?.password || "missing:").split(":");
    const actual = await derive(password, salt);
    check(
      row && timingSafeEqual(actual, Buffer.from(key, "hex")),
      "Incorrect email or password",
      401,
    );
    user = row.id;
  }
  const sid = randomBytes(32).toString("hex"),
    ttl = 604800000;
  const account = transaction(() => {
    if (registering) {
      const result = run(
        "INSERT INTO users(name,email,password) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING",
        name,
        email,
        encoded,
      );
      check(result.changes, "Email already registered", 409);
      user = result.lastInsertRowid;
    }
    run(
      "DELETE FROM sessions WHERE expires<=? OR token=?",
      Date.now(),
      req.token,
    );
    run(
      "INSERT INTO sessions VALUES(?,?,?)",
      digest(sid),
      user,
      Date.now() + ttl,
    );
    return me(user);
  });
  res.cookie(cookieName, sid, { ...cookieOptions, maxAge: ttl }).json(account);
});
api.use((req, res, next) => {
  check(req.uid, "Sign in to continue", 401);

  next();
});
api.post("/logout", (req, res) => {
  run("DELETE FROM sessions WHERE token=?", req.token);
  res.clearCookie(cookieName, cookieOptions).json({});
});
api.get("/me", (req, res) => res.json(me(req.uid)));
api.put("/me", (req, res) => {
  const { name, bio, teach, learn, revision } = req.body;
  check(
    req.body.id === undefined || req.body.id === req.uid,
    "Account changed. Reload before saving.",
    409,
  );
  check(
    Number.isSafeInteger(revision),
    "Reload your profile before saving",
    409,
  );
  transaction(() => {
    check(
      run(
        "UPDATE users SET name=?,bio=?,revision=revision+1 WHERE id=? AND revision=?",
        clean(name, 60),
        clean(bio, 600, 0),
        req.uid,
        revision,
      ).changes,
      "Profile changed elsewhere. Reload the latest version before saving.",
      409,
    );
    saveSkills(req.uid, "teach", teach);
    saveSkills(req.uid, "learn", learn);
  });
  res.json(me(req.uid));
});
api.get("/users/:id", (req, res) => res.json(profile(id(req.params.id))));
function coverage(wants, offers) {
  const available = new Set(offers.map((s) => s.name.toLowerCase()));
  return wants.length
    ? wants.filter((s) => available.has(s.name.toLowerCase())).length /
        wants.length
    : 0;
}
api.get("/users", (req, res) => {
  const q = searchKey(clean(req.query.q ?? "", 60, 0)),
    category = clean(req.query.category ?? "", 40, 0);
  const mine = profile(req.uid);
  const people = all(
    `SELECT id FROM users u WHERE id<>?
 AND (?='' OR instr(search_key(u.name),?) OR EXISTS
 (SELECT 1 FROM skills WHERE user=u.id AND instr(search_key(name),?)))
 AND (?='' OR EXISTS(SELECT 1 FROM skills WHERE user=u.id AND kind='teach' AND category=?))`,
    req.uid,
    q,
    q,
    q,
    category,
    category,
  ).map(({ id }) => {
    const p = profile(id);
    return {
      ...p,
      match: Math.round(
        50 * (coverage(mine.learn, p.teach) + coverage(p.learn, mine.teach)),
      ),
    };
  });
  res.json(people.sort((a, b) => b.match - a.match || a.id - b.id));
});
api.get("/threads", (req, res) => {
  res.json(
    all(
      `SELECT u.id,u.name,max(m.id) latest FROM messages m JOIN users u
 ON u.id=CASE WHEN sender=? THEN recipient ELSE sender END
 WHERE sender=? OR recipient=? GROUP BY u.id ORDER BY latest DESC`,
      req.uid,
      req.uid,
      req.uid,
    ),
  );
});
api.get("/messages/:peer", (req, res) => {
  const peer = id(req.params.peer),
    user = req.uid;
  res.json({
    name: profile(peer).name,
    items: all(
      `SELECT * FROM messages WHERE
 (sender=? AND recipient=?) OR (sender=? AND recipient=?) ORDER BY id`,
      user,
      peer,
      peer,
      user,
    ),
  });
});
api.post("/messages/:peer", (req, res) => {
  const peer = id(req.params.peer);
  check(
    peer !== req.uid && one("SELECT id FROM users WHERE id=?", peer),
    "Invalid recipient",
  );
  run(
    "INSERT INTO messages(sender,recipient,body,created) VALUES(?,?,?,?)",
    req.uid,
    peer,
    clean(req.body.body, 1500),
    Date.now(),
  );
  res.status(201).json({});
});
const HALF_HOUR = 30 * 60 * 1000;
const GRACE = 7 * 24 * 60 * 60 * 1000;
function timing(lesson) {
  const ends = lesson.starts + lesson.units * HALF_HOUR;
  return { ends, deadline: ends + GRACE };
}
// Lazy cleanup also runs inside write transactions to cover competing requests.
// Expiry can release a reservation, never authorize a transfer.
function releaseExpired(now) {
  run(
    `UPDATE lessons SET status='cancelled'
       WHERE (status='pending' AND starts<=?)
          OR (status='accepted' AND starts+units*?+?<=?)`,
    now,
    HALF_HOUR,
    GRACE,
    now,
  );
}
api.get("/lessons", (req, res) => {
  const now = Date.now();
  releaseExpired(now);
  res.json(
    all(
      `SELECT l.*,u.name,r.stars FROM lessons l JOIN users u
 ON u.id=CASE WHEN learner=? THEN teacher ELSE learner END
 LEFT JOIN reviews r ON r.lesson=l.id AND r.reviewer=?
 WHERE learner=? OR teacher=? ORDER BY l.id DESC`,
      req.uid,
      req.uid,
      req.uid,
      req.uid,
    ).map((lesson) => ({
      ...lesson,
      ...timing(lesson),
      canComplete: lesson.status === "accepted" && now >= timing(lesson).ends,
    })),
  );
});
api.post("/lessons", (req, res) => {
  const { teacher, starts, units } = req.body;
  const skill = clean(req.body.skill, 40);
  check(Number.isSafeInteger(teacher) && teacher > 0 && teacher !== req.uid);
  check(
    Number.isInteger(starts) &&
      starts > Date.now() &&
      starts < 8640000000000000 - GRACE - 8 * HALF_HOUR,
    "Choose a future date",
  );
  check(
    Number.isInteger(units) && units >= 1 && units <= 8,
    "Choose 0.5 to 4 hours",
  );
  transaction(() => {
    check(
      one(
        "SELECT 1 FROM skills WHERE user=? AND name=? AND kind='teach'",
        teacher,
        skill,
      ),
      "Skill unavailable",
    );
    const now = Date.now();
    check(starts > now, "Choose a future time");
    const account = me(req.uid);
    check(
      account.units - account.held >= units,
      "Insufficient available credits",
      409,
    );
    run(
      "INSERT INTO lessons(learner,teacher,skill,starts,units) VALUES(?,?,?,?,?)",
      req.uid,
      teacher,
      skill,
      starts,
      units,
    );
  });
  res.status(201).json({});
});
function lessonFor(req) {
  const lesson = one(
    "SELECT * FROM lessons WHERE id=? AND (learner=? OR teacher=?)",
    id(req.params.id),
    req.uid,
    req.uid,
  );
  check(lesson, "Lesson not found", 404);
  return lesson;
}
api.post("/lessons/:id/:action", (req, res, next) => {
  const { action } = req.params;
  // Persist already-due releases even if a late action is rejected and rolls back.
  releaseExpired(Date.now());
  if (action === "review") return next();
  transaction(() => {
    const now = Date.now();
    releaseExpired(now);
    const l = lessonFor(req),
      teaching = l.teacher === req.uid;
    check(
      ["pending", "accepted"].includes(l.status),
      "Lesson already closed",
      409,
    );
    if (action === "accept" || action === "reject") {
      check(teaching, "Only the teacher can respond", 403);
      check(l.status === "pending", "Already answered", 409);
      run(
        "UPDATE lessons SET status=? WHERE id=?",
        action === "accept" ? "accepted" : "rejected",
        l.id,
      );
    } else if (action === "cancel") {
      check(
        !l.learnerDone &&
          !l.teacherDone &&
          (!teaching || l.status === "accepted"),
        "Cannot cancel this lesson",
        409,
      );
      run("UPDATE lessons SET status='cancelled' WHERE id=?", l.id);
    } else {
      check(action === "complete");
      check(now >= timing(l).ends, "The scheduled lesson has not ended", 409);
      const field = teaching ? "teacherDone" : "learnerDone";
      check(
        l.status === "accepted" && !l[field],
        "Cannot confirm this lesson",
        409,
      );
      run("UPDATE lessons SET " + field + "=1 WHERE id=?", l.id);
      if (teaching ? l.learnerDone : l.teacherDone) {
        run("INSERT INTO transfers VALUES(?,?)", l.id, Date.now());
        check(
          run(
            "UPDATE users SET units=units-? WHERE id=? AND units>=?",
            l.units,
            l.learner,
            l.units,
          ).changes,
          "Insufficient credits",
          409,
        );
        run("UPDATE users SET units=units+? WHERE id=?", l.units, l.teacher);
        run("UPDATE lessons SET status='completed' WHERE id=?", l.id);
      }
    }
  });
  res.json({});
});
api.post("/lessons/:id/review", (req, res) => {
  const { stars, feedback } = req.body;
  check(
    Number.isInteger(stars) && stars >= 1 && stars <= 5,
    "Choose 1 to 5 stars",
  );
  transaction(() => {
    const l = lessonFor(req);
    check(l.status === "completed", "Complete the lesson first", 409);
    const target = req.uid === l.teacher ? l.learner : l.teacher;
    check(
      run(
        "INSERT INTO reviews VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
        l.id,
        req.uid,
        target,
        stars,
        clean(feedback, 600),
      ).changes,
      "Already reviewed",
      409,
    );
  });
  res.status(201).json({});
});

api.use((req, res) => reject(res, 404, "Unknown endpoint"));
api.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError)
    return reject(res, error.status, error.message);
  if (error.status === 413)
    return reject(res, 413, "Request body exceeds 16 KB");
  if (error.status === 415)
    return reject(res, 415, "Unsupported request encoding");
  if (error.status === 400)
    return reject(res, 400, "Invalid request body or URL");
  // SQLite extended result codes retain the primary code in the low byte.
  if ([5, 6].includes(error.errcode & 255)) {
    res.set("Retry-After", "1");
    return reject(res, 503, "Database busy. Try again.");
  }
  console.error("API failure", req.method, error.code || error.name);
  reject(res, 500, "Server error");
});
async function seed() {
  const names =
    "Maya Chen,Leo Park,Amira Reed,Noah Diaz,Isla Stone,Theo Bell,Leila Shah,Sam Vale,Aria Kim,Max Lin,Nora Ali,Eli Fox,Ada Lake,Luca West,Ivy Rose,Ezra Hall,Mia Ray,Omar Lane,Zoe Moon,Kai Young".split(
      ",",
    );
  const topics = [
    "Photography",
    "Guitar",
    "Spanish",
    "Python",
    "Yoga",
    "Marketing",
    "Illustration",
    "Piano",
    "French",
    "Web design",
    "Cooking",
    "Accounting",
    "Watercolor",
    "Singing",
    "English",
    "JavaScript",
    "Running",
    "Public speaking",
    "Pottery",
    "Violin",
  ];
  const topic = (i) => ({
    name: topics[i],
    category: categories[[1, 3, 2, 0, 4, 5][i % 6]],
  });
  for (const [i, name] of names.entries()) {
    const email = name.split(" ")[0].toLowerCase() + "@demo.test";
    if (one("SELECT id FROM users WHERE email=?", email)) continue;
    const password = await hash(
      i < 2 ? "LearnTogether24!" : randomBytes(32).toString("hex"),
    );
    transaction(() => {
      const user = run(
        "INSERT INTO users(name,email,password,bio) VALUES(?,?,?,?)",
        name,
        email,
        password,
        "I teach " +
          topics[i] +
          " through hands-on practice. Looking for a partner to learn " +
          topics[i ^ 1] +
          ".",
      ).lastInsertRowid;
      saveSkills(user, "teach", [topic(i), topic((i + 6) % 20)]);
      saveSkills(user, "learn", [topic(i ^ 1)]);
    });
  }
}
if (process.argv.includes("--seed")) await seed();
else {
  if (demo) {
    await seed();
    const learner = one(
      "SELECT id FROM users WHERE email=?",
      "maya@demo.test",
    ).id;
    const teacher = one(
      "SELECT id FROM users WHERE email=?",
      "leo@demo.test",
    ).id;
    run(
      "INSERT INTO lessons(learner,teacher,skill,starts,units,status) VALUES(?,?,?,?,1,'accepted')",
      learner,
      teacher,
      "Guitar",
      Date.now() - 2 * HALF_HOUR,
    );
    console.log("Fictional demo database", databasePath);
  }
  const server = createServer(app);
  if (production) app.use(express.static("dist"));
  else {
    const vite = await import("vite");
    const dev = await vite.createServer({
      server: { middlewareMode: true, hmr: { server } },
    });
    app.use(dev.middlewares);
  }
  server.listen(config.port, config.host, () => {
    const { address, port } = server.address();
    console.log(
      "http://" +
        (address.includes(":") ? "[" + address + "]" : address) +
        ":" +
        port,
    );
  });
}
