import test from "node:test";
import assert from "node:assert/strict";
import { start, stop, cleanup, seed, query } from "./helpers.js";
test("SkillSwap integration", async (t) => {
  t.after(cleanup);
  await seed();
  await seed();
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
      const data = { name: "Updated", bio: "hello", teach: [skill], learn: [] };
      await c("me", data, 200, "PUT");
      await c(
        "me",
        { ...data, name: "Bad", teach: [skill, skill] },
        400,
        "PUT",
      );
      assert.equal((await c("me")).name, "Updated");
    },
  );
  await t.test("search and reciprocal scores", async () => {
    const result = await a("users?q=GUITAR&category=Music");
    assert.equal(result[0].match, 100);
    assert.equal(result.find((p) => p.id === 21).match, 50);
    assert.equal(result[0].email, undefined);
    assert.equal((await a("users?q=Leo%20Park")).length, 1);
    assert.deepEqual(await a("users?q=%27%20OR%201=1"), []);
  });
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
    await b("lessons/1/reject", {});
    await a("lessons", lesson, 201);
    await a("lessons/2/cancel", {});
    await a("lessons", lesson, 201);
    await b("lessons/3/accept", {});
    await b("lessons/3/review", review, 409);
    await c("lessons/3/complete", {}, 404);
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
});
