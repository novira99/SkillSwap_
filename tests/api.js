import test from "node:test";
import assert from "node:assert/strict";
import { start, stop, cleanup, seed, query, setStart } from "./helpers.js";
test("SkillSwap integration", async (t) => {
  t.after(cleanup);
  await seed();
  await t.test(
    "upgrade existing profiles and reseed without duplicates",
    async () => {
      // Recreate the older users schema in the temporary database only.
      query("ALTER TABLE users DROP COLUMN revision");
      query("UPDATE users SET bio='Before upgrade' WHERE id=1 RETURNING id");
      await seed();
      const upgraded = query("SELECT revision,bio FROM users WHERE id=1");
      assert.equal(upgraded.revision, 0);
      assert.equal(upgraded.bio, "Before upgrade");
    },
  );
  assert.equal(query("SELECT count(*) n FROM users").n, 20);
  let url = await start();
  function client() {
    let cookie = "";
    return async (path, body, status = 200, method = body ? "POST" : "GET") => {
      const res = await fetch(url + "/api/" + path, {
        method,
        headers: { cookie, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (status === "race") return res.status;
      assert.equal(res.status, status, path + JSON.stringify(data));
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return data;
    };
  }
  const a = client(),
    b = client(),
    c = client();
  const password = "LearnTogether24!",
    email = "maya@demo.test";
  await t.test(
    "authentication, restart persistence and profile rollback",
    async () => {
      await a("me", null, 401);
      await a("login", { email, password: "badpassword" }, 401);
      await a("login", { email, password });
      await b("login", { email: "leo@demo.test", password });
      const user = { email: "c@test.test", name: "Third", password };
      assert.equal((await c("register", user)).units, 4);
      await c("register", user, 409);
      await stop();
      url = await start();
      assert.equal((await a("me")).id, 1);
      const skill = { name: "Guitar", category: "Music" };
      const data = {
        revision: 0,
        name: "Updated",
        bio: "hello",
        teach: [skill],
        learn: [],
      };
      await c("me", data, 200, "PUT");
      await c(
        "me",
        { ...data, revision: 1, name: "Bad", teach: [skill, skill] },
        400,
        "PUT",
      );
      assert.equal((await c("me")).name, "Updated");
    },
  );
  await t.test("search, compatibility scores and explanations", async () => {
    const result = await a("users?q=GUITAR&category=Music");
    const leo = result.find((p) => p.id === 2);
    const third = result.find((p) => p.id === 21);
    assert.equal(leo.match, 100);
    assert.equal(leo.matchDetails.matched, 1);
    assert.equal(leo.matchDetails.requested, 1);
    assert.deepEqual(leo.matchDetails.theyCanLearn.skills, ["Photography"]);
    assert.equal(third.match, 100);
    assert.deepEqual(third.matchDetails.youCanLearn.skills, ["Guitar"]);
    assert.equal(result[0].email, undefined);
    assert.equal((await a("users?q=Leo%20Park")).length, 1);
    assert.deepEqual(await a("users?q=%27%20OR%201=1"), []);
  });
  await t.test("learning edits and stale profile conflict", async () => {
    const old = await c("me");
    const learn = [{ name: "Bağlama", category: "Music" }];
    const saved = await c(
      "me",
      { ...old, name: "Işık Öztürk", learn },
      200,
      "PUT",
    );
    assert.equal(saved.revision, old.revision + 1);
    await c("me", { ...old, name: "stale" }, 409, "PUT");
    assert.deepEqual((await c("me")).learn, learn);
  });
  await t.test(
    "Unicode names and skills, Turkish I and decomposed accents",
    async () => {
      for (const q of [
        "ışık",
        "ISIK",
        "İŞİK",
        "O\u0308ztu\u0308rk",
        "BAĞLAMA",
        "baglama",
      ]) {
        const found = await a("users?q=" + encodeURIComponent(q));
        assert.equal(found[0].name, "Işık Öztürk");
      }
    },
  );
  await t.test("private persisted messages", async () => {
    await a("messages/2", { body: "   " }, 400);
    await a("messages/2", { body: "Hi", sender: 21 }, 201);
    await stop();
    url = await start();
    assert.equal((await b("messages/1")).items[0].body, "Hi");
    assert.deepEqual((await c("messages/1?recipient=2")).items, []);
    assert.deepEqual(await c("threads"), []);
  });
  const lesson = {
    teacher: 2,
    skill: "Guitar",
    units: 1,
    starts: Date.now() + 3600000,
  };
  const review = { stars: 5, feedback: "Excellent" };
  await t.test("authorization, reservations and releases", async () => {
    await a("lessons", { ...lesson, units: 1.5 }, 400);
    await a("lessons", { ...lesson, units: 4 }, 201);
    await a("lessons", lesson, 409);
    await a("lessons/1/accept", {}, 403);
    await c("lessons/1/accept", {}, 404);
    assert.equal((await a("me")).held, 4);
    await b("lessons/1/reject", {});
    assert.equal((await a("me")).held, 0);
    await a("lessons", lesson, 201);
    await a("lessons/2/cancel", {});
    assert.equal((await a("me")).held, 0);
    await a("lessons", lesson, 201);
    await b("lessons/3/accept", {});
    await b("lessons/3/review", review, 409);
    await c("lessons/3/complete", {}, 404);
  });
  await t.test("premature completion before and during lesson", async () => {
    await b("lessons/3/complete", {}, 409);
    setStart(3, Date.now() - 60000);
    await a("lessons/3/complete", {}, 409);
    assert.equal((await a("lessons"))[0].canComplete, false);
    setStart(3, Date.now() - 1801000);
    assert.equal((await b("lessons"))[0].canComplete, true);
    await b("lessons/3/complete", {});
    await b("lessons/3/complete", {}, 409);
    assert.equal((await a("me")).units, 4);
  });
  await t.test("concurrent final confirmations transfer once", async () => {
    const responses = await Promise.all(
      [1, 2].map(() => a("lessons/3/complete", {}, "race")),
    );
    assert.deepEqual(responses.sort(), [200, 409]);
    assert.equal((await a("me")).units, 3);
    assert.equal((await b("me")).units, 5);
    assert.equal(query("SELECT count(*) n FROM transfers").n, 1);
    await a("lessons", { ...lesson, units: 4 }, 409);
  });
  await t.test("accepted cancellation releases reserved units", async () => {
    await a("lessons", lesson, 201);
    await b("lessons/4/accept", {});
    await c("lessons/4/cancel", {}, 404);
    await b("lessons/4/cancel", {});
    assert.equal((await a("me")).held, 0);
  });
  await t.test(
    "expired pending and abandoned confirmations release without payment",
    async () => {
      await a("lessons", lesson, 201);
      setStart(5, Date.now() - 1000);
      await b("lessons/5/accept", {}, 409);
      assert.equal((await a("me")).held, 0);
      await a("lessons", lesson, 201);
      await b("lessons/6/accept", {});
      setStart(6, Date.now() - 3600000);
      await a("lessons/6/complete", {});
      await b("lessons/6/cancel", {}, 409);
      assert.equal((await a("me")).held, 1);
      setStart(6, Date.now() - 8 * 86400000);
      await b("lessons/6/complete", {}, 409);
      assert.equal(
        query("SELECT status FROM lessons WHERE id=6").status,
        "cancelled",
      );
      await a("lessons/6/review", review, 409);
      assert.equal((await a("lessons"))[0].status, "cancelled");
      assert.equal((await a("me")).held, 0);
      assert.equal((await a("me")).units, 3);
      assert.equal((await b("me")).units, 5);
      assert.equal(query("SELECT count(*) n FROM transfers").n, 1);
    },
  );
  await t.test(
    "unconfirmed accepted lesson expires and cannot settle",
    async () => {
      await a("lessons", lesson, 201);
      await b("lessons/7/accept", {});
      setStart(7, Date.now() - 8 * 86400000);
      assert.equal((await a("me")).held, 0);
      await b("lessons/7/complete", {}, 409);
      assert.equal(query("SELECT count(*) n FROM transfers").n, 1);
    },
  );
  await t.test(
    "foreign origin refused and matching origin allowed",
    async () => {
      for (const origin of ["https://example.invalid", url]) {
        const response = await fetch(url + "/api/login", {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        assert.equal(response.status, origin === url ? 200 : 403);
        if (response.ok)
          assert.match(
            response.headers.get("set-cookie"),
            /HttpOnly.*SameSite=Strict/i,
          );
      }
    },
  );
  await t.test("review constraints and logout", async () => {
    await c("lessons/3/review", review, 404);
    await b("lessons/3/review", { ...review, stars: 6 }, 400);
    await b("lessons/3/review", review, 201);
    await b("lessons/3/review", review, 409);
    await a("lessons/3/review", review, 201);
    assert.equal((await a("users/2")).reviews.length, 1);
    await a("logout", {});
    await a("me", null, 401);
  });

  await t.test("expired session denied", async () => {
    query("UPDATE sessions SET expires=0 WHERE user=2 RETURNING expires");
    await b("me", null, 401);
    await b("messages/1", null, 401);
    await b("lessons", lesson, 401);
  });
  await t.test("authentication throttle after 30 attempts", async () => {
    await stop();
    url = await start();
    for (let i = 0; i < 30; i++) await c("login", {}, 400);
    await c("login", { email, password }, 429);
    await c("register", {}, 429);
  });
});
