// Run after npm run build. Uses a separate SQLite database and an ephemeral loopback port.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createServer } = require("node:net");
const { randomBytes } = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { setTimeout: delay } = require("node:timers/promises");
const { setupAddress } = require("../lib/local-store.cjs");
test("rostered students sign in directly and can replace their initial password", async () => {
  const dir = mkdtempSync(join(tmpdir(), "is-accounts-")),
    previous = process.env.IS_CLASSROOM_DATA_DIR;
  process.env.IS_CLASSROOM_DATA_DIR = dir;
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const base = "http://127.0.0.1:" + port;
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      stdio: "ignore",
      windowsHide: true,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    },
  );
  const exited = once(server, "exit");
  async function call(portal, body, cookie) {
    const headers = { Origin: base, "Content-Type": "application/json" };
    if (cookie) headers.Cookie = cookie;
    return fetch(base + "/api/local-school?portal=" + portal, {
      headers,
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  const password = randomBytes(20).toString("hex");
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        if ((await call("staff")).status === 401) {
          ready = true;
          break;
        }
      } catch {}
      await delay(400);
    }
    assert.ok(ready, "local server ready");
    const code = setupAddress().split("=")[1];
    const activate = await call("staff", {
      action: "activate",
      login: "teacher",
      name: "Teacher",
      password: "1234",
      code,
    });
    assert.equal(activate.status, 200);
    const firstStaff = activate.headers.get("set-cookie").split(";")[0];
    const setupCode = setupAddress().split("=")[1];
    const staffAgain = await call("staff", {
      action: "activate",
      login: "teacher",
      password: "1234",
      code: setupCode,
    });
    assert.equal(staffAgain.status, 200);
    const changedOwner = await call(
      "staff",
      {
        action: "changePassword",
        currentPassword: "1234",
        newPassword: password,
      },
      firstStaff,
    );
    assert.equal(changedOwner.status, 200);
    assert.equal(setupAddress(), "/classroom");
    assert.equal(
      (
        await call(
          "staff",
          null,
          staffAgain.headers.get("set-cookie").split(";")[0],
        )
      ).status,
      401,
    );
    const staff = changedOwner.headers.get("set-cookie").split(";")[0];
    const snapshot = async () => (await call("staff", null, staff)).json();
    const { db, revision } = await snapshot();
    const rows = ["00001", "00002", "00003"].map((code, i) => ({
      code,
      name: "Test " + i,
      level: "ม.5",
      room: "ม.5/1",
      number: String(i + 1),
    }));
    assert.equal(
      (
        await call(
          "staff",
          {
            action: "command",
            revision,
            command: {
              op: "import",
              data: { rows, term: db.semesters[0].id, mode: "skip" },
            },
          },
          staff,
        )
      ).status,
      200,
    );
    const roster = await snapshot();
    const registration = { action: "login", login: "00001", password: "00001" };
    const removed = roster.db.student_enrollments.find((e) => e.number === "3");
    const trash = await call(
      "staff",
      {
        action: "command",
        revision: roster.revision,
        command: {
          op: "trash",
          table: "student_enrollments",
          id: removed.id,
          data: {},
        },
      },
      staff,
    );
    assert.equal(trash.status, 200);
    for (const login of ["1", "teacher", "unknown", "00003"]) {
      assert.equal(
        (await call("student", { ...registration, login })).status,
        401,
      );
    }
    assert.equal(
      (await call("student", { ...registration, password: "wrong" })).status,
      401,
    );
    assert.equal((await call("staff", registration)).status, 401);
    const [issued, second] = await Promise.all([
      call("student", registration),
      call("student", registration),
    ]);
    assert.equal(issued.status, 200);
    assert.match(issued.headers.get("set-cookie"), /HttpOnly/);
    const session = issued.headers.get("set-cookie").split(";")[0];
    assert.equal(
      (await snapshot()).db.profiles.filter((p) => p.role === "student").length,
      1,
    );
    const student = await (await call("student", null, session)).json();
    assert.equal(student.actor.role, "student");
    assert.deepEqual(
      student.db.students.map((s) => s.code),
      ["00001"],
    );
    assert.equal((await call("staff", null, session)).status, 401);
    assert.equal(student.temporaryPassword, true);
    assert.equal((await call("student", registration)).status, 200);
    assert.equal(second.status, 200);
    const secondSession = second.headers.get("set-cookie").split(";")[0];
    assert.equal(
      (
        await call(
          "student",
          {
            action: "changePassword",
            currentPassword: "wrong-password",
            newPassword: password,
          },
          session,
        )
      ).ok,
      false,
    );
    const changed = await call(
      "student",
      {
        action: "changePassword",
        currentPassword: "00001",
        newPassword: password,
      },
      session,
    );
    assert.equal(changed.status, 200);
    assert.equal((await call("student", null, secondSession)).status, 401);
    const refreshed = changed.headers.get("set-cookie").split(";")[0];
    assert.equal(
      (await (await call("student", null, refreshed)).json()).temporaryPassword,
      false,
    );
    assert.equal((await call("student", registration)).status, 401);
    assert.equal(
      (
        await call("student", {
          ...registration,
          login: "00002",
          password: "00002",
        })
      ).status,
      200,
    );
    assert.equal(
      (await call("student", { action: "logout" }, refreshed)).status,
      200,
    );
    assert.equal((await call("student", null, session)).status, 401);
    assert.equal(
      (
        await call("student", {
          action: "login",
          login: "00001",
          password: "incorrect",
        })
      ).status,
      401,
    );
    assert.equal(
      (await call("student", { action: "login", login: "00001", password }))
        .status,
      200,
    );
  } finally {
    server.kill();
    await exited;
    if (previous === undefined) delete process.env.IS_CLASSROOM_DATA_DIR;
    else process.env.IS_CLASSROOM_DATA_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});
