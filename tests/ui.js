import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { start, seed, cleanup, folder } from "./helpers.js";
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
try {
  await seed();
  const url = await start();
  browser = await chromium.launch({
    channel: "chrome",
    env: { ...process.env, TMPDIR: resolve(folder) },
    args: ["--disable-background-networking"],
  });
  async function page(width) {
    const p = await browser.newPage({ viewport: { width, height: 850 } });
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (r) =>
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
  await login(a, "maya");
  await login(b, "leo");
  await a.reload();
  await visible(a, "Hello, Maya");
  await click(a, "Discover");
  await a.getByPlaceholder("Search by skill or name").fill("Leo Park");
  await a.getByLabel("Teaching category").selectOption("Music");
  await visible(a, "100% match");
  await click(a, "View profile →");
  await click(a, "Message");
  await b.goto(url + "/#Messages/1");
  await visible(b, "Start your conversation");
  await a.getByPlaceholder("Write a message").fill("Ready for guitar?");
  await a.getByLabel("Send").click();
  await visible(b, "Ready for guitar?");
  await layout(b);
  await a.getByText("Leo Park · View profile").click();
  await a.locator("[name=starts]").fill("2039-05-01T10:30");
  await click(a, "Send request");
  await visible(a, "PENDING");
  await click(b, "Exchanges");
  await click(b, "accept");
  await layout(b);
  await click(b, "complete");
  await visible(b, "Waiting for partner");
  await click(a, "complete");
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
  await a.getByLabel("teach skill").fill("CSS");
  await click(a, "Save profile");
  await visible(a, "Profile saved");
  await a.reload();
  assert.equal(await a.getByLabel("teach skill").inputValue(), "CSS");
  assert.deepEqual(errors, []);
  console.log("Browser workflow passed at 1280 and 375 pixels");
} finally {
  await browser?.close();
  await cleanup();
}
