import test from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { readConfig } from "../backend-config.js";
import { start, stop, cleanup, query, setStart } from "./helpers.js";

const production = { production: true, demo: false };
test("deployment config fails closed and keeps Vite local", () => {
  for (const values of [
    { PORT: "70000" },
    { SKILLSWAP_DB: ":memory:" },
    { PORT: "1.5" },
    { HOST: "0.0.0.0" },
    { ALLOWED_ORIGINS: "*" },
    { ALLOWED_ORIGINS: "https://example.test/path" },
    { HOST: "0.0.0.0", ALLOWED_ORIGINS: "http://example.test" },
    { SECURE_COOKIES: "false", ALLOWED_ORIGINS: "https://example.test" },
    { TRUSTED_PROXY_IP: "true" },
    { SECURE_COOKIES: "yes" },
  ])
    assert.throws(() => readConfig(values, production));
  const hosted = readConfig(
    { HOST: "0.0.0.0", PORT: "8080", ALLOWED_ORIGINS: "https://example.test" },
    production,
  );
  assert.equal(hosted.secure, true);
  assert.equal(hosted.port, 8080);
  assert.equal(
    readConfig({ HOST: "0.0.0.0" }, { production: false }).host,
    "127.0.0.1",
  );
});

// HTTP connects only to the temporary loopback listener. Simulate a proxy by
// supplying its preserved public Host header, without resolving any DNS name.
function send(url, path, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request(url + "/api/" + path, { method, headers }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () =>
        resolve({ status: res.statusCode, headers: res.headers, data }),
      );
    });
    req.on("error", reject);
    req.end(body);
  });
}
const json = { "Content-Type": "application/json" };
const account = {
  name: "Ada",
  email: "ada@local.test",
  password: "SamplePass123",
};
test("isolated backend contracts", async (t) => {
  t.after(cleanup);
  let url = await start();
  const post = (path, body, cookie = "") =>
    send(url, path, {
      method: "POST",
      headers: { ...json, cookie },
      body: JSON.stringify(body),
    });
  await t.test(
    "health probe works without authentication and leaks no details",
    async () => {
      const res = await send(url, "health");
      assert.equal(res.status, 200);
      assert.deepEqual(JSON.parse(res.data), { status: "ok" });
      assert.equal(res.headers["cache-control"], "no-store");
      assert.equal((await send(url, "health", { method: "HEAD" })).data, "");
      assert.equal((await send(url, "me")).status, 401);
    },
  );
  await t.test(
    "safe error contracts for invalid bodies, credentials and identifiers",
    async () => {
      for (const [body, type, status, code] of [
        ["{", "application/json", 400, "INVALID_REQUEST"],
        ["[]", "application/json", 400, "INVALID_REQUEST"],
        ["{}", "text/plain", 415, "UNSUPPORTED_MEDIA_TYPE"],
        [
          JSON.stringify({ s: "x".repeat(17000) }),
          "application/json",
          413,
          "BODY_TOO_LARGE",
        ],
      ]) {
        const res = await send(url, "register", {
          method: "POST",
          headers: { "Content-Type": type },
          body,
        });
        assert.equal(res.status, status);
        assert.equal(JSON.parse(res.data).code, code);
        assert.deepEqual(Object.keys(JSON.parse(res.data)).sort(), [
          "code",
          "error",
        ]);
      }
      assert.equal(
        (await post("register", { ...account, password: "         " })).status,
        400,
      );
      assert.equal(
        (await post("register", { ...account, name: "x\0y" })).status,
        400,
      );
    },
  );
  await t.test(
    "registration rolls back when session creation fails",
    async () => {
      query(
        "CREATE TRIGGER block_session BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT,'private database failure'); END",
      );
      const res = await post("register", account);
      assert.equal(res.status, 500);
      assert.deepEqual(JSON.parse(res.data), {
        error: "Server error",
        code: "INTERNAL_ERROR",
      });
      assert.equal(query("SELECT count(*) n FROM users").n, 0);
      query("DROP TRIGGER block_session");
    },
  );
  let learner, teacher;
  await t.test(
    "session rotation, server-side logout and restart persistence",
    async () => {
      const first = await post("register", account);
      assert.equal(first.status, 200);
      const cookie = first.headers["set-cookie"][0].split(";")[0];
      assert.ok(
        !query("SELECT token FROM sessions").token.includes(cookie.slice(4)),
      );
      const login = await post("login", account, cookie);
      const rotated = login.headers["set-cookie"][0].split(";")[0];
      assert.notEqual(rotated, cookie);
      assert.equal(
        (await send(url, "me", { headers: { cookie } })).status,
        401,
      );
      await stop();
      url = await start();
      assert.equal(
        (await send(url, "me", { headers: { cookie: rotated } })).status,
        200,
      );
      await post("logout", {}, rotated);
      assert.equal(
        (await send(url, "me", { headers: { cookie: rotated } })).status,
        401,
      );
      learner = (await post("login", account)).headers["set-cookie"][0].split(
        ";",
      )[0];
      teacher = (
        await post("register", { ...account, email: "b@local.test" })
      ).headers["set-cookie"][0].split(";")[0];
      assert.equal(
        (await send(url, "users/-1", { headers: { cookie: teacher } })).status,
        400,
      );
      assert.equal(
        (await send(url, "absent", { headers: { cookie: teacher } })).status,
        404,
      );
    },
  );
  await t.test(
    "settlement failure rolls back the flags, ledger and both balances",
    async () => {
      const saved = await send(url, "me", {
        method: "PUT",
        headers: { ...json, cookie: teacher },
        body: JSON.stringify({
          revision: 0,
          name: "Teacher",
          bio: "",
          teach: [{ name: "Piano", category: "Music" }],
          learn: [],
        }),
      });
      assert.equal(saved.status, 200);
      const lesson = {
        teacher: 2,
        skill: " Piano ",
        starts: Date.now() + 3600000,
        units: 2,
      };
      assert.equal(
        (await post("lessons", { ...lesson, teacher: -1 }, learner)).status,
        400,
      );
      assert.equal((await post("lessons", lesson, learner)).status, 201);
      assert.equal(query("SELECT skill FROM lessons").skill, "Piano");
      await post("lessons/1/accept", {}, teacher);
      setStart(1, Date.now() - 7200000);
      assert.equal((await post("lessons/1/complete", {}, teacher)).status, 200);
      query(
        "CREATE TRIGGER block_credit BEFORE UPDATE OF units ON users WHEN NEW.id=2 BEGIN SELECT RAISE(ABORT,'test failure'); END",
      );
      assert.equal((await post("lessons/1/complete", {}, learner)).status, 500);
      assert.equal(query("SELECT count(*) n FROM transfers").n, 0);
      assert.equal(query("SELECT count(*) n FROM users WHERE units=4").n, 2);
      assert.equal(query("SELECT learnerDone FROM lessons").learnerDone, 0);
      query("DROP TRIGGER block_credit");
      assert.equal((await post("lessons/1/complete", {}, learner)).status, 200);
      assert.equal(query("SELECT count(*) n FROM transfers").n, 1);
      assert.equal(query("SELECT units FROM users WHERE id=1").units, 2);
      assert.equal(query("SELECT units FROM users WHERE id=2").units, 6);
      assert.equal(query("PRAGMA integrity_check").integrity_check, "ok");
      assert.equal(query("PRAGMA foreign_key_check"), undefined);
    },
  );
  await t.test(
    "configured HTTPS origins, host, preflight and secure cookie attributes",
    async () => {
      await stop();
      const origin = "https://skills.example.test";
      url = await start({
        ALLOWED_ORIGINS: origin + ",https://app.example.test",
        SECURE_COOKIES: "true",
      });
      const headers = { ...json, Host: "skills.example.test", Origin: origin };
      assert.equal(
        (
          await send(url, "me", {
            headers: { ...headers, Host: "other.example.test" },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await send(url, "me", {
            headers: { ...headers, Origin: "https://other.example.test" },
          })
        ).status,
        403,
      );
      const options = await send(url, "me", {
        headers: { ...headers, Origin: "https://app.example.test" },
        method: "OPTIONS",
      });
      assert.equal(options.status, 204);
      assert.equal(
        options.headers["access-control-allow-origin"],
        "https://app.example.test",
      );
      assert.equal(options.headers["access-control-allow-credentials"], "true");
      const result = await send(url, "login", {
        method: "POST",
        headers,
        body: JSON.stringify(account),
      });
      assert.equal(result.status, 200);
      const cookie = result.headers["set-cookie"][0];
      assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
      const logout = await send(url, "logout", {
        method: "POST",
        headers: { ...headers, cookie: cookie.split(";")[0] },
        body: "{}",
      });
      assert.match(
        logout.headers["set-cookie"][0],
        /HttpOnly; Secure; SameSite=Strict/,
      );
    },
  );
  await t.test("health reports a database read failure safely", async () => {
    query("ALTER TABLE users RENAME TO offline_users");
    const result = await send(url, "health");
    assert.equal(result.status, 503);
    assert.deepEqual(JSON.parse(result.data), {
      error: "Database unavailable",
      code: "UNAVAILABLE",
    });
    query("ALTER TABLE offline_users RENAME TO users");
  });
});
