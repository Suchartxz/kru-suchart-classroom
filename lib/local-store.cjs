// The launcher and the loopback server use the same project-local, non-public directory.
const { DatabaseSync } = require("node:sqlite");
const { mkdirSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { createHash, randomBytes, scryptSync } = require("node:crypto");
const digest = (value) => createHash("sha256").update(value).digest("hex");
function openStore() {
  const directory =
    process.env.IS_CLASSROOM_DATA_DIR ||
    resolve(process.cwd(), ".local-school");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, "school.sqlite"));
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts(profile TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS temporary_accounts(profile TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, profile TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY, student TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);`);
  if (db.prepare("PRAGMA user_version").get().user_version === 0) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (db.prepare("PRAGMA user_version").get().user_version === 0) {
        const temporary = db
          .prepare(
            "SELECT a.profile FROM accounts a JOIN temporary_accounts t ON t.profile=a.profile WHERE a.login LIKE 'student:%'",
          )
          .all();
        if (temporary.length) {
          const school = JSON.parse(
            db.prepare("SELECT data FROM workspace WHERE id=1").get().data,
          );
          const update = db.prepare(
            "UPDATE accounts SET salt=?, password=? WHERE profile=?",
          );
          for (const { profile } of temporary) {
            const student = school.students.find((s) => s.profile === profile);
            if (!student) continue;
            const salt = randomBytes(16).toString("hex");
            update.run(
              salt,
              scryptSync(student.code, salt, 64).toString("hex"),
              profile,
            );
            db.prepare("DELETE FROM sessions WHERE profile=?").run(profile);
          }
        }
        db.exec("PRAGMA user_version=1");
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  return db;
}
function setupAddress() {
  const db = openStore();
  try {
    db.exec("BEGIN IMMEDIATE");
    const temporaryOwner = db
      .prepare(
        "SELECT 1 FROM temporary_accounts t JOIN accounts a ON a.profile=t.profile WHERE a.login LIKE 'staff:%'",
      )
      .get();
    if (db.prepare("SELECT 1 FROM workspace").get() && !temporaryOwner) {
      db.exec("COMMIT");
      return "/classroom";
    }
    const code = randomBytes(24).toString("base64url");
    db.prepare(
      "INSERT OR REPLACE INTO invites(hash,student,expires) VALUES(?, 'owner', ?)",
    ).run(digest(code), Date.now() + 15 * 60_000);
    db.exec("COMMIT");
    return "/classroom#activate=" + code;
  } finally {
    db.close();
  }
}
module.exports = { openStore, digest, setupAddress };
