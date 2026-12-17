import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, realpathSync, existsSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
const demo = process.argv.includes("--demo");
if (demo) mkdirSync("data", { recursive: true });
// The presentation always gets its own new database, even when a DB override exists.
export const databasePath = demo
  ? mkdtempSync("data/demo-") + "/skills.db"
  : process.env.SKILLSWAP_DB || "data/skills.db";
// Never place the database or WAL sidecars in a served or rebuilt directory.
function checkLocation(path) {
  for (const name of ["client", "dist", "node_modules"]) {
    const root = resolve(name);
    if (path === root || path.startsWith(root + sep))
      throw Error("Unsafe SKILLSWAP_DB location");
  }
}
if (databasePath !== ":memory:") {
  checkLocation(resolve(databasePath));
  const directory = dirname(databasePath);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  checkLocation(realpathSync(directory));
  if (existsSync(databasePath)) checkLocation(realpathSync(databasePath));
}
export const db = new DatabaseSync(databasePath);

export function searchKey(text) {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i");
}
db.function("search_key", { deterministic: true }, searchKey);
db.exec(`
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,
 bio TEXT DEFAULT '',units INTEGER NOT NULL DEFAULT 4 CHECK(units>=0)) STRICT;
CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY,user INTEGER REFERENCES users ON DELETE CASCADE,expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS skills(
 user INTEGER REFERENCES users ON DELETE CASCADE,kind TEXT CHECK(kind IN ('teach','learn')),
 name TEXT COLLATE NOCASE,category TEXT,PRIMARY KEY(user,kind,name));
CREATE INDEX IF NOT EXISTS topics ON skills(category,name);
CREATE TABLE IF NOT EXISTS messages(
 id INTEGER PRIMARY KEY,sender INTEGER REFERENCES users,recipient INTEGER REFERENCES users,
 body TEXT NOT NULL,created INTEGER NOT NULL,CHECK(sender<>recipient));
CREATE INDEX IF NOT EXISTS threads ON messages(sender,recipient,id);
CREATE INDEX IF NOT EXISTS inbox ON messages(recipient,id);
CREATE TABLE IF NOT EXISTS lessons(
 id INTEGER PRIMARY KEY,learner INTEGER REFERENCES users,teacher INTEGER REFERENCES users,
 skill TEXT NOT NULL,starts INTEGER NOT NULL,units INTEGER NOT NULL CHECK(units BETWEEN 1 AND 8),
 status TEXT DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','cancelled','completed')),
 learnerDone INTEGER DEFAULT 0,teacherDone INTEGER DEFAULT 0,CHECK(teacher<>learner)) STRICT;
CREATE INDEX IF NOT EXISTS outgoing ON lessons(learner,status);
CREATE INDEX IF NOT EXISTS incoming ON lessons(teacher,status);
CREATE TABLE IF NOT EXISTS transfers(
 lesson INTEGER PRIMARY KEY REFERENCES lessons,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reviews(
 lesson INTEGER REFERENCES lessons,reviewer INTEGER REFERENCES users,target INTEGER REFERENCES users,
 stars INTEGER CHECK(stars BETWEEN 1 AND 5),feedback TEXT NOT NULL,PRIMARY KEY(lesson,reviewer));
CREATE INDEX IF NOT EXISTS ratings ON reviews(target);
`);
export const one = (sql, ...args) => db.prepare(sql).get(...args);
export const all = (sql, ...args) => db.prepare(sql).all(...args);
export const run = (sql, ...args) => db.prepare(sql).run(...args);
export function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

// Additive migration preserves all existing profiles.
if (
  !all("PRAGMA table_info(users)").some((column) => column.name === "revision")
) {
  db.exec("ALTER TABLE users ADD COLUMN revision INTEGER NOT NULL DEFAULT 0");
}
