import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
mkdirSync("data", { recursive: true });
export const folder = mkdtempSync("data/test-");
const env = {
  ...process.env,
  SKILLSWAP_DB: folder + "/storage/test.db",
  PORT: "0",
};
// Local tests must not inherit deployment policy or persistent storage.
for (const key of [
  "HOST",
  "ALLOWED_ORIGINS",
  "SECURE_COOKIES",
  "TRUSTED_PROXY_IP",
])
  delete env[key];
let server;
export async function seed() {
  const child = spawn(process.execPath, ["server.js", "--seed"], {
    env,
    stdio: "inherit",
  });
  if ((await once(child, "exit"))[0]) throw Error("seed failed");
}
export async function start(settings = {}) {
  server = spawn(
    process.execPath,
    process.env.TEST_DEV ? ["server.js"] : ["server.js", "--production"],
    { env: { ...env, ...settings }, stdio: ["ignore", "pipe", "inherit"] },
  );
  const line = await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Server failed");
    }),
  ]);
  return line[0].toString().trim();
}
export async function stop() {
  if (server?.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, "exit");
  }
}
export async function cleanup() {
  await stop();
  rmSync(folder, { recursive: true, force: true });
}
export function query(sql) {
  const db = new DatabaseSync(env.SKILLSWAP_DB);
  try {
    return db.prepare(sql).get();
  } finally {
    db.close();
  }
}

// Move only an isolated test fixture through time. The server always uses its real clock.
export function setStart(id, starts) {
  const db = new DatabaseSync(env.SKILLSWAP_DB);
  try {
    if (
      !db.prepare("UPDATE lessons SET starts=? WHERE id=?").run(starts, id)
        .changes
    )
      throw Error("Missing test lesson");
  } finally {
    db.close();
  }
}
