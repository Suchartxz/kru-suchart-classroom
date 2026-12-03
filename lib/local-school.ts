import "server-only";
import {
  randomBytes,
  randomUUID,
  scrypt as derive,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import { openStore, digest } from "./local-store.cjs";
import {
  academicYear,
  empty,
  scope,
  tables,
  type DB,
  type Actor,
  type Command,
} from "./model";
import { applyCommand, check } from "./domain";
const scrypt = promisify(derive);
const sessionLife = 8 * 60 * 60 * 1000;
const initialPassword = "1234";
function isTemporary(store: Store, profile: string) {
  return !!store
    .prepare("SELECT 1 FROM temporary_accounts WHERE profile=?")
    .get(profile);
}
const invalidLogin = "ชื่อบัญชีหรือรหัสผ่านไม่ถูกต้อง";
class LocalError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
type Store = DatabaseSync;
function load(s: Store) {
  const r = s.prepare("SELECT data,revision FROM workspace WHERE id=1").get();
  if (!r) throw new LocalError("กรุณาให้ครูเปิดห้องเรียนในเครื่องก่อน", 401);
  return { db: JSON.parse(String(r.data)) as DB, revision: Number(r.revision) };
}
function cookieName(req: Request) {
  return new URL(req.url).searchParams.get("portal") === "student"
    ? "is_student_session"
    : "is_staff_session";
}
function token(req: Request) {
  return (
    req.headers
      .get("cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookieName(req) + "="))
      ?.split("=")[1] || ""
  );
}
function writer(s: Store, state: DB, revision: number) {
  s.prepare("UPDATE workspace SET data=?,revision=? WHERE id=1").run(
    JSON.stringify(state),
    revision + 1,
  );
}
function actorFor(req: Request, s: Store, db: DB): Actor {
  const row = s
    .prepare("SELECT profile FROM sessions WHERE hash=? AND expires>?")
    .get(digest(token(req)), Date.now());
  const p = row && db.profiles.find((p) => p.id === row.profile);
  if (
    !p ||
    (p.role === "student") !== (cookieName(req) === "is_student_session")
  )
    throw new LocalError("กรุณาเข้าสู่ระบบ", 401);
  return { id: p.id, name: p.name, role: p.role };
}
function response(data: unknown, req: Request, value?: string) {
  const h = new Headers({ "Cache-Control": "no-store" });
  if (value !== undefined)
    h.set(
      "Set-Cookie",
      cookieName(req) +
        "=" +
        value +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        (value ? sessionLife / 1000 : 0) +
        (new URL(req.url).protocol === "https:" ? "; Secure" : ""),
    );
  return Response.json(data, { headers: h });
}
function session(s: Store, profile: string) {
  const value = randomBytes(32).toString("base64url");
  s.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
  s.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    digest(value),
    profile,
    Date.now() + sessionLife,
  );
  return value;
}
function transaction<T>(s: Store, fn: () => T) {
  s.exec("BEGIN IMMEDIATE");
  try {
    const v = fn();
    s.exec("COMMIT");
    return v;
  } catch (e) {
    s.exec("ROLLBACK");
    throw e;
  }
}
function limit(s: Store, key: string) {
  const time = Date.now();
  s.prepare("DELETE FROM attempts WHERE until<=?").run(time);
  const r = s
    .prepare(
      "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count",
    )
    .get(digest(key), time + 600000);
  if (Number(r?.count) > 15)
    throw new LocalError("ลองใหม่อีกครั้งใน 10 นาที", 429);
}
function registeredStudent(db: DB, login: string) {
  const matches = db.students.filter(
    (st) => String(st.code).toLowerCase() === login,
  );
  const student = matches[0];
  if (matches.length !== 1) throw new LocalError(invalidLogin, 401);
  const enrollment = db.student_enrollments.find(
    (e) => e.student === student.id && !e.deleted_at,
  );
  if (!enrollment) throw new LocalError(invalidLogin, 401);
  return { student, enrollment };
}

async function createStudentAccount(
  store: Store,
  login: string,
  accountLogin: string,
) {
  const salt = randomBytes(16).toString("hex");
  const hash = ((await scrypt(initialPassword, salt, 64)) as Buffer).toString(
    "hex",
  );
  transaction(store, () => {
    if (store.prepare("SELECT 1 FROM accounts WHERE login=?").get(accountLogin))
      return;
    if (!store.prepare("SELECT 1 FROM workspace WHERE id=1").get())
      throw new LocalError(invalidLogin, 401);
    const { db, revision } = load(store);
    const { student, enrollment } = registeredStudent(db, login);
    if (student.profile) throw new LocalError(invalidLogin, 401);
    const profile = randomUUID();
    student.profile = profile;
    db.profiles.push({ id: profile, role: "student", name: enrollment.name });
    store
      .prepare("INSERT INTO accounts VALUES(?,?,?,?)")
      .run(profile, accountLogin, salt, hash);
    store.prepare("INSERT INTO temporary_accounts VALUES(?)").run(profile);
    writer(store, db, revision);
  });
}
function newSchool(name: string, legacy?: DB) {
  let db: DB;
  const id = randomUUID();
  if (legacy) {
    check(
      tables.every((t) => Array.isArray(legacy[t])),
      "ข้อมูลเดิมในเบราว์เซอร์ไม่สมบูรณ์",
    );
    db = legacy;
    for (const st of db.students) delete st.profile;
    // Imported browser identities are historical records, never authenticated accounts.
  } else {
    db = empty();
    const year = randomUUID();
    db.academic_years.push({
      id: year,
      year: academicYear(),
      state: "open",
      current: true,
    });
    db.semesters.push({ id: randomUUID(), year, name: "ภาคเรียนที่ 1" });
    db.school_settings.push({
      id: randomUUID(),
      name: "IS Classroom",
      subject: "Independent Study",
      retention: 30,
    });
  }
  const actor: Actor = { id, name, role: "admin" };
  db.profiles.push({ ...actor });
  db.teachers.push({ id });
  return { db, actor };
}
export async function localSchool(req: Request) {
  if (
    process.env.VERCEL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
    return Response.json(
      { error: "ใช้ระบบเข้าสู่ระบบของโรงเรียน" },
      { status: 404 },
    );
  let s: Store | undefined;
  try {
    if (req.method === "POST") {
      const origin = req.headers.get("origin");
      if (
        !origin ||
        origin !== new URL(req.url).protocol + "//" + req.headers.get("host")
      )
        throw new LocalError("คำขอไม่ถูกต้อง", 403);
    }
    if (req.method === "GET" && !token(req))
      throw new LocalError("กรุณาเข้าสู่ระบบ", 401);
    s = openStore();
    const store = s!;
    if (req.method === "GET") {
      const { db, revision } = load(store),
        actor = actorFor(req, store, db);
      return response(
        {
          db: scope(db, actor),
          revision,
          actor,
          temporaryPassword: isTemporary(store, actor.id),
        },
        req,
      );
    }
    const raw = await req.text();
    check(raw.length <= 4000000, "ข้อมูลใหญ่เกินกำหนด");
    const d = JSON.parse(raw);
    if (d.action === "logout") {
      store
        .prepare("DELETE FROM sessions WHERE hash=?")
        .run(digest(token(req)));
      return response({ ok: true }, req, "");
    }
    if (d.action === "changePassword") {
      const { db } = load(store),
        actor = actorFor(req, store, db),
        current = String(d.currentPassword ?? ""),
        next = String(d.newPassword ?? "");
      check(
        current.length > 0 && current.length <= 200,
        "กรอกรหัสผ่านปัจจุบัน",
      );
      check(
        next.length >= 12 && next.length <= 200 && next !== current,
        "ใช้รหัสผ่านใหม่ 12–200 ตัวอักษรที่ต่างจากรหัสเดิม",
      );
      limit(store, "change:" + actor.id);
      const a = store
        .prepare("SELECT login,salt,password FROM accounts WHERE profile=?")
        .get(actor.id);
      check(a, "ไม่พบบัญชี");
      const oldHash = (await scrypt(current, String(a.salt), 64)) as Buffer;
      check(
        timingSafeEqual(oldHash, Buffer.from(String(a.password), "hex")),
        "รหัสผ่านปัจจุบันไม่ถูกต้อง",
      );
      const salt = randomBytes(16).toString("hex");
      const hash = ((await scrypt(next, salt, 64)) as Buffer).toString("hex");
      return transaction(store, () => {
        actorFor(req, store, db);
        const updated = store
          .prepare(
            "UPDATE accounts SET salt=?,password=? WHERE profile=? AND password=?",
          )
          .run(salt, hash, actor.id, a.password);
        check(
          updated.changes === 1,
          "รหัสผ่านมีการเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่",
        );
        store
          .prepare("DELETE FROM temporary_accounts WHERE profile=?")
          .run(actor.id);
        store.prepare("DELETE FROM sessions WHERE profile=?").run(actor.id);
        store
          .prepare("DELETE FROM attempts WHERE key IN (?,?)")
          .run(digest("change:" + actor.id), digest("login:" + a.login));
        return response({ ok: true }, req, session(store, actor.id));
      });
    }
    if (d.action === "login" || d.action === "activate") {
      const login = String(d.login || "")
          .trim()
          .toLowerCase(),
        password = String(d.password || "");
      check(
        login.length > 0 &&
          login.length <= 100 &&
          password.length > 0 &&
          password.length <= 200,
        "ตรวจสอบชื่อบัญชีและรหัสผ่าน",
      );
      const studentPortal = cookieName(req) === "is_student_session";
      const accountLogin = (studentPortal ? "student:" : "staff:") + login;
      if (d.action === "login") {
        if (!studentPortal && password === initialPassword)
          throw new LocalError(
            "กรอกรหัสเปิดบัญชีส่วนตัวเพื่อเข้าสู่ระบบด้วย 1234",
            401,
          );
        limit(store, "login:" + accountLogin);
        if (
          studentPortal &&
          password === initialPassword &&
          !store
            .prepare("SELECT 1 FROM accounts WHERE login=?")
            .get(accountLogin)
        ) {
          await createStudentAccount(store, login, accountLogin);
        }
        const a = store
          .prepare("SELECT * FROM accounts WHERE login=?")
          .get(accountLogin);
        const hash = (await scrypt(
          password,
          String(a?.salt ?? "unknown-account"),
          64,
        )) as Buffer;
        const match = timingSafeEqual(
          hash,
          Buffer.from(String(a?.password ?? "00".repeat(64)), "hex"),
        );
        if (!a || !match) throw new LocalError(invalidLogin, 401);
        return transaction(store, () => {
          if (
            !store
              .prepare("SELECT 1 FROM accounts WHERE profile=? AND password=?")
              .get(a.profile, a.password) ||
            (!studentPortal && isTemporary(store, String(a.profile)))
          )
            throw new LocalError(invalidLogin, 401);
          const { db } = load(store);
          const p = db.profiles.find((x) => x.id === a.profile);
          if (
            !p ||
            (p.role === "student") !== studentPortal ||
            (studentPortal &&
              registeredStudent(db, login).student.profile !== p.id)
          )
            throw new LocalError(invalidLogin, 401);
          store
            .prepare("DELETE FROM attempts WHERE key=?")
            .run(digest("login:" + accountLogin));
          return response({ ok: true }, req, session(store, p.id));
        });
      }
      if (studentPortal) throw new LocalError(invalidLogin, 401);
      const code = String(d.code || "").trim();
      check(code.length >= 12 && code.length <= 128, "รหัสเปิดบัญชีไม่ถูกต้อง");
      const temporary = password === initialPassword;
      check(
        temporary || password.length >= 12,
        "ใช้รหัสเริ่มต้น 1234 หรือรหัสส่วนตัวอย่างน้อย 12 ตัวอักษร",
      );
      const invitation = () =>
        store
          .prepare(
            "SELECT student FROM invites WHERE student='owner' AND hash=? AND expires>?",
          )
          .get(digest(code), Date.now());
      check(invitation(), "รหัสเปิดบัญชีไม่ถูกต้องหรือหมดอายุแล้ว");
      const salt = randomBytes(16).toString("hex"),
        hash = ((await scrypt(password, salt, 64)) as Buffer).toString("hex");
      return transaction(store, () => {
        const inv = invitation();
        check(inv, "รหัสเปิดบัญชีหมดอายุหรือใช้ไปแล้ว");
        const existing = store
          .prepare("SELECT profile FROM accounts WHERE login=?")
          .get(accountLogin);
        if (existing) {
          const { db } = load(store),
            profile = String(existing.profile);
          check(
            temporary &&
              isTemporary(store, profile) &&
              db.profiles.some((p) => p.id === profile && p.role === "admin"),
            "รหัสเปิดบัญชีไม่ตรงกับบัญชีหรือบัญชีนี้ตั้งรหัสผ่านส่วนตัวแล้ว",
          );
          store.prepare("DELETE FROM invites WHERE hash=?").run(digest(code));
          return response({ ok: true }, req, session(store, profile));
        }
        check(
          !store.prepare("SELECT 1 FROM workspace").get(),
          "ตั้งค่าห้องเรียนแล้ว",
        );
        const { db, actor } = newSchool(
          String(d.name || "ครูผู้ดูแล")
            .trim()
            .slice(0, 100),
          d.legacy,
        );
        const profile = actor.id;
        store
          .prepare("INSERT INTO workspace VALUES(1,1,?)")
          .run(JSON.stringify(db));
        store
          .prepare("INSERT INTO accounts VALUES(?,?,?,?)")
          .run(profile, accountLogin, salt, hash);
        if (temporary)
          store
            .prepare("INSERT INTO temporary_accounts VALUES(?)")
            .run(profile);
        store.prepare("DELETE FROM invites WHERE hash=?").run(digest(code));
        return response({ ok: true }, req, session(store, profile));
      });
    }
    return transaction(store, () => {
      const { db, revision } = load(store),
        actor = actorFor(req, store, db);
      check(d.action === "command" && d.command, "คำสั่งไม่ถูกต้อง");
      check(d.revision === revision, "ข้อมูลมีการเปลี่ยนแปลง กรุณาลองอีกครั้ง");
      if (d.command.op === "linkAccount" || d.command.op === "role")
        throw new LocalError("คำสั่งนี้ใช้ไม่ได้กับบัญชีในเครื่อง", 403);
      const result = applyCommand(db, actor, d.command as Command);
      writer(store, db, revision);
      return response(
        { actor, db: scope(db, actor), revision: revision + 1, result },
        req,
      );
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Error && !(e as NodeJS.ErrnoException).code
            ? e.message
            : "ไม่สามารถทำรายการได้",
      },
      {
        status: e instanceof LocalError ? e.status : 400,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } finally {
    s?.close();
  }
}
