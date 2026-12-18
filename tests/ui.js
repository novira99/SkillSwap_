import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { start, seed, cleanup, folder, setStart } from "./helpers.js";
import { resolve } from "node:path";
let browser;
const errors = [];
const click = (p, text) => p.getByText(text, { exact: true }).click();
const visible = (p, text) =>
  p.getByText(text, { exact: false }).first().waitFor();
async function layout(p) {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    p.url(),
  );
}
let layouts = 0;
async function inspectPage(p) {
  const original = p.viewportSize();
  for (const width of [320, 375, 768, 961, 1280]) {
    await p.setViewportSize({ width, height: 850 });
    await layout(p);
    layouts++;
  }
  await p.setViewportSize(original);
  assert.equal(await p.locator("main").count(), 1);
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  const unnamed = await p.evaluate(() =>
    Array.from(document.querySelectorAll("input,textarea,select,button,a"))
      .filter(
        (el) =>
          !el.getAttribute("aria-label") &&
          !el.labels?.length &&
          !el.innerText.trim(),
      )
      .map((el) => el.outerHTML),
  );
  assert.deepEqual(unnamed, []);
}
try {
  await seed();
  const url = await start();
  browser = await chromium.launch({
    channel: "chrome",
    env: { ...process.env, TMPDIR: resolve(folder) },
    args: ["--disable-background-networking"],
  });
  async function page(width) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
    });
    context.setDefaultTimeout(15000);
    context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    const p = await context.newPage();
    await context.route("**/*", (r) =>
      r.request().url().startsWith(url) ? r.continue() : r.abort(),
    );
    await p.goto(url);
    await visible(p, "Join SkillSwap");
    await layout(p);
    return p;
  }
  async function login(p, name) {
    await p.locator("header").getByText("Log in").click();
    await p.getByLabel("Email").fill(name + "@demo.test");
    await p.getByLabel("Password").fill("LearnTogether24!");
    await p.locator("form button").click();
    await visible(p, "Suggested partners");
    await layout(p);
  }
  const a = await page(1280),
    b = await page(375);
  await inspectPage(a);
  await a.keyboard.press("Tab");
  assert.equal(await a.evaluate(() => document.activeElement.tagName), "A");
  assert.equal(
    await a.evaluate(() => document.activeElement.textContent),
    "Skip to main content",
  );
  await a.keyboard.press("Enter");
  assert.equal(
    await a.evaluate(() => document.activeElement.id),
    "main-content",
  );
  await login(a, "maya");
  await login(b, "leo");
  await a.reload();
  await visible(a, "Hello, Maya");
  await inspectPage(a);
  const usersRoute = /\/api\/users\?/;
  await a.route(
    usersRoute,
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Temporarily unavailable" }),
      }),
    { times: 1 },
  );
  await click(a, "Discover");
  await visible(a, "Temporarily unavailable");
  await click(a, "Try again");
  await a.getByPlaceholder("Search by skill or name").fill("Leo Park");
  await a.getByLabel("Teaching category").selectOption("Music");
  await visible(a, "100% match");
  const leoCard = a.locator("article").filter({ hasText: "Leo Park" });
  await visible(leoCard, "You can learn: Guitar");
  await visible(leoCard, "They can learn from you: Photography");
  await inspectPage(a);
  await click(a, "Clear filters");
  assert.equal(
    await a.getByPlaceholder("Search by skill or name").inputValue(),
    "",
  );
  await a.getByPlaceholder("Search by skill or name").fill("Leo Park");
  await visible(a, "100% match");
  await a.locator('a[href="#Member/2"]').click();
  await click(a, "Message");
  await b.goto(url + "/#Messages/1");
  await visible(b, "Start your conversation");
  await a.getByPlaceholder("Write a message").fill("Ready for guitar?");
  await a.getByLabel("Send").click();
  await visible(b, "Ready for guitar?");
  await inspectPage(b);
  await a.getByText("Leo Park · View profile").click();
  await visible(a, "Request a lesson");
  await inspectPage(a);
  const booking = await a.context().newPage();
  booking.setDefaultTimeout(12000);
  await booking.goto(url + "/#Member/2");
  await visible(booking, "2 credits available");
  const future = new Date(Date.now() + 86400000);
  const date = new Date(future.getTime() - future.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  async function request() {
    await a.goto(url + "/#Member/2");
    const past = new Date(Date.now() - 86400000);
    const pastLocal = new Date(
      past.getTime() - past.getTimezoneOffset() * 60000,
    )
      .toISOString()
      .slice(0, 16);
    await a.locator("[name=starts]").fill(pastLocal);
    await click(a, "Send request");
    await visible(a, "Choose a future date and time.");
    await a.locator("[name=starts]").fill(date);
    await click(a, "Send request");
    await visible(a, "PENDING");
    await visible(booking, "1.5 credits available");
  }
  await request();
  await click(b, "Exchanges");
  await click(b, "reject");
  await visible(booking, "2 credits available");
  await visible(a, "REJECTED");
  await a.goto(url + "/#Member/2");
  await visible(a, "2 credits available");
  await request();
  await click(b, "accept");
  await visible(b, "Completion opens");
  assert.equal(await b.getByText("complete", { exact: true }).count(), 0);
  await click(b, "cancel");
  await visible(booking, "2 credits available");
  await request();
  await click(b, "accept");
  await visible(b, "Completion opens");
  await inspectPage(b);
  setStart(3, Date.now() - 3600000);
  const dash = await b.context().newPage();
  await dash.goto(url + "/#Dashboard");
  await visible(dash, "2 credits");
  await click(b, "complete");
  await visible(b, "Waiting for partner");
  await click(a, "complete");
  await visible(dash, "2.5 credits");
  await visible(booking, "1.5 credits available");
  await dash.close();
  await booking.close();
  await a.locator("[name=stars]").selectOption("5");
  await a.getByPlaceholder("Share feedback").fill("Wonderful lesson");
  await click(a, "Post review");
  await visible(a, "Reviewed");
  await click(b, "Profile");
  await visible(b, "Wonderful lesson");
  await click(b, "Dashboard");
  await visible(b, "2.5 credits");
  await click(a, "Dashboard");
  await visible(a, "1.5 credits");
  await a.getByLabel("Log out").click();
  await click(a, "Join SkillSwap");
  await a.getByLabel("Full name").fill("UI Student");
  await a.getByLabel("Email").fill("student@test.test");
  await a.getByLabel("Password").fill("TestPassword123");
  await click(a, "Register");
  await click(a, "Add teaching skill");
  await a.getByLabel("teach skill", { exact: true }).fill("CSS");
  await click(a, "Add learning skill");
  await a.getByLabel("learn skill", { exact: true }).fill("Türkçe");
  await a.getByLabel("learn category").selectOption("Languages");
  await click(a, "Save profile");
  await visible(a, "Profile saved");
  await a.reload();
  assert.equal(
    await a.getByLabel("teach skill", { exact: true }).inputValue(),
    "CSS",
  );
  assert.equal(
    await a.getByLabel("learn skill", { exact: true }).inputValue(),
    "Türkçe",
  );
  await inspectPage(a);
  await a.getByLabel("About me").fill("Keep my draft");
  const newer = await (await a.request.get(url + "/api/me")).json();
  assert.ok(
    (
      await a.request.put(url + "/api/me", {
        data: { ...newer, bio: "Changed elsewhere" },
      })
    ).ok(),
  );
  await visible(a, "Your profile changed elsewhere");
  assert.equal(await a.getByLabel("About me").inputValue(), "Keep my draft");
  assert.ok(await a.getByText("Save profile").isDisabled());
  await click(a, "Discard draft and reload");
  assert.equal(
    await a.getByLabel("About me").inputValue(),
    "Changed elsewhere",
  );
  await a.getByLabel("Full name").fill("   ");
  await click(a, "Save profile");
  await visible(a, "Enter your full name.");
  assert.equal(await a.evaluate(() => document.activeElement.name), "name");
  console.log(layouts, "width checks passed, labels and landmarks checked");
  assert.deepEqual(errors, []);
  console.log("Browser workflow passed at 1280 and 375 pixels");
} finally {
  await browser?.close();
  await cleanup();
}
