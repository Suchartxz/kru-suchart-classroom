const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const ts = require("typescript");

// Run the real Next handlers and Supabase client against an isolated provider fixture.
const originalLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  if (name.startsWith("@/lib/"))
    name = path.join(__dirname, "..", name.slice(2));
  return originalLoad.call(this, name, ...args);
};
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
const { empty } = require("../lib/model.ts");
const { POST } = require("../app/api/student-login/route.ts");
const { GET } = require("../app/api/workspace/route.ts");

test("roster login, first-use retry, student scope and password change", async (t) => {
  const origin = "http://school.test";
  process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-test";
  process.env.SUPABASE_SECRET_KEY = "server-key-test";
  const db = empty();
  const student = { id: randomUUID(), code: "00007" };
  db.students.push(student, { id: randomUUID(), code: "00008" });
  db.student_enrollments.push(
    ...db.students.map((s) => ({
      id: randomUUID(),
      student: s.id,
      name: "ผู้เรียนทดสอบ",
      room: "test-room",
    })),
  );
  const accounts = new Map(),
    passwords = new Map(),
    sessions = new Map();
  let revision = 1,
    retryCommit = true;
  const json = (body, status = 200) => Response.json(body, { status });
  const denied = () =>
    json(
      { error_code: "invalid_credentials", msg: "Invalid login credentials" },
      400,
    );
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const req = new Request(input, init),
      url = new URL(req.url),
      body = req.method === "GET" ? {} : await req.json(),
      token = req.headers.get("authorization")?.slice(7);
    assert.equal(url.origin, origin);
    const name = url.pathname;
    if (name.startsWith("/rest/") || name.startsWith("/auth/v1/admin/"))
      assert.equal(token, process.env.SUPABASE_SECRET_KEY);
    if (name === "/auth/v1/admin/users") {
      if (accounts.has(body.email))
        return json({ error_code: "email_exists", msg: "Already exists" }, 422);
      const user = {
        id: randomUUID(),
        email: body.email,
        app_metadata: body.app_metadata,
        user_metadata: body.user_metadata,
        created_at: new Date().toISOString(),
      };
      accounts.set(body.email, user);
      passwords.set(user.id, body.password);
      db.profiles.push({
        id: user.id,
        name: body.user_metadata.display_name,
        role: "student",
      });
      revision++;
      return json(user);
    }
    if (name.startsWith("/auth/v1/admin/users/"))
      return json([...accounts.values()].find((u) => name.endsWith(u.id)));
    if (name === "/auth/v1/token") {
      const user = accounts.get(body.email);
      if (!user || passwords.get(user.id) !== body.password) return denied();
      const access_token = randomUUID();
      sessions.set(access_token, user);
      return json({
        access_token,
        refresh_token: randomUUID(),
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    }
    if (name === "/auth/v1/user") {
      const user = sessions.get(token);
      if (!user) return denied();
      if (req.method === "PUT") {
        if (body.current_password !== passwords.get(user.id)) return denied();
        passwords.set(user.id, body.password);
      }
      return json(user);
    }
    if (name === "/rest/v1/rpc/classroom_snapshot")
      return json({ revision, db });
    if (name === "/rest/v1/rpc/classroom_commit") {
      if (retryCommit) {
        retryCommit = false;
        revision++;
        return json(false);
      }
      if (body.expected !== revision) return json(false);
      const row = body.changes.students.save[0];
      Object.assign(
        db.students.find((s) => s.id === row.id),
        row,
      );
      revision++;
      return json(true);
    }
    const table = name.split("/").at(-1);
    let rows;
    if (table === "students")
      rows = db.students.filter(
        (s) => "eq." + s.code === url.searchParams.get("payload->>code"),
      );
    if (table === "student_enrollments")
      rows = db.student_enrollments.filter(
        (e) =>
          "eq." + e.student === url.searchParams.get("student_id") &&
          !e.deleted_at,
      );
    if (table === "profiles")
      rows = db.profiles.filter(
        (p) => "eq." + p.id === url.searchParams.get("id"),
      );
    assert.ok(rows, "unexpected request " + name);
    return json(rows.length ? { payload: rows[0] } : null);
  });
  function post(fields, token) {
    return POST(
      new Request(origin + "/api/student-login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify(fields),
      }),
    );
  }
  const login = (login, password) => post({ action: "login", login, password });
  const workspace = (token) =>
    GET(
      new Request(origin + "/api/workspace", {
        headers: { authorization: "Bearer " + token },
      }),
    );
  assert.equal((await login("7", "00007")).status, 401);
  assert.equal((await login("00007", "wrong")).status, 401);
  assert.equal((await login("00007", "1234")).status, 401);
  assert.equal(accounts.size, 0);
  const initial = await login("00007", "00007");
  assert.equal(initial.status, 200, await initial.clone().text());
  const token = (await initial.json()).session.access_token;
  const mine = await (await workspace(token)).json();
  assert.equal(mine.actor.role, "student");
  assert.deepEqual(
    mine.db.students.map((s) => s.code),
    ["00007"],
  );
  const personal = "รหัสส่วนตัวทดสอบ-" + randomUUID();
  const change = (old, pw) =>
    post(
      { action: "changePassword", currentPassword: old, newPassword: pw },
      token,
    );
  assert.equal((await change("wrong", personal)).status, 401);
  assert.equal((await change("00007", "tiny")).status, 400);
  assert.equal((await change("00007", personal)).status, 200);
  assert.equal((await login("00007", "00007")).status, 401);
  assert.equal((await login("00007", personal)).status, 200);
  assert.equal(accounts.size, 1);
  db.student_enrollments[0].deleted_at = "today";
  assert.equal((await workspace(token)).status, 401);
  assert.equal((await login("00007", personal)).status, 401);
});
