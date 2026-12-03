import "server-only";
import { createHash } from "node:crypto";
import {
  createClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import { AccessError, service, snapshot } from "./server";
import type { DB, Item } from "./model";

const invalid = () =>
  new AccessError("รหัสประจำตัวนักเรียนหรือรหัสผ่านไม่ถูกต้อง");
const unavailable = () =>
  new Error("เชื่อมต่อระบบบัญชีนักเรียนไม่ได้ กรุณาลองอีกครั้ง");

function studentPassword(id: string, password: string) {
  // Supabase enforces password length. Encode the full input (including Thai)
  // to a fixed length before the provider applies its own password hashing.
  return (
    "Is1!" +
    createHash("sha256")
      .update(JSON.stringify(["classroom-student-v1", id, password]))
      .digest("base64url")
  );
}

export function passwordClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}

function checkProvider(error: { status?: number } | null) {
  if (error?.status === 429)
    throw new Error("ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่");
  if (error && (!error.status || error.status >= 500)) throw unavailable();
}

async function signIn(client: SupabaseClient, email: string, password: string) {
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  checkProvider(error);
  if (error || !data.session || !data.user) throw invalid();
  return {
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    },
    user: data.user,
  };
}

async function linkedAccount(admin: SupabaseClient, student: Item) {
  const { data, error } = await admin.auth.admin.getUserById(student.profile);
  checkProvider(error);
  if (error || !data.user?.email) throw invalid();
  const marker = data.user.app_metadata.classroom_student;
  if (marker !== undefined && marker !== student.id) throw invalid();
  return {
    email: data.user.email,
    managed: marker === student.id,
    legacy:
      marker === student.id &&
      data.user.app_metadata.roster_password_version !== 2,
  };
}

async function bindAccount(admin: SupabaseClient, student: Item, user: User) {
  if (user.app_metadata.classroom_student !== student.id) throw invalid();
  // The auth trigger creates the profile. Use the same revision lock as Excel import.
  for (let i = 0; i < 4; i++) {
    const { data, error } = await admin.rpc("classroom_snapshot");
    if (error) throw unavailable();
    const db = data.db as DB;
    const row = db.students.find(
      (s) => s.id === student.id && s.code === student.code,
    );
    const profile = db.profiles.find((p) => p.id === user.id);
    if (
      !row ||
      profile?.role !== "student" ||
      !db.student_enrollments.some((e) => e.student === row.id && !e.deleted_at)
    )
      throw invalid();
    if (row.profile === user.id) return;
    if (row.profile || db.students.some((s) => s.profile === user.id))
      throw invalid();
    const saved = await admin.rpc("classroom_commit", {
      expected: data.revision,
      changes: { students: { save: [{ ...row, profile: user.id }] } },
    });
    if (saved.error) throw unavailable();
    if (saved.data) return;
  }
  throw new Error("ทะเบียนกำลังมีการเปลี่ยนแปลง กรุณาลองเข้าสู่ระบบอีกครั้ง");
}

export async function studentLogin(code: unknown, password: unknown) {
  if (
    typeof code !== "string" ||
    !code.trim() ||
    code.trim().length > 50 ||
    typeof password !== "string" ||
    !password ||
    password.length > 200
  )
    throw invalid();
  const admin = service();
  const studentResult = await admin
    .from("students")
    .select("payload")
    .eq("payload->>code", code.trim())
    .maybeSingle();
  if (studentResult.error) throw unavailable();
  const student: Item | undefined = studentResult.data?.payload;
  if (!student) throw invalid();
  const enrolled = await admin
    .from("student_enrollments")
    .select("payload")
    .eq("student_id", student.id)
    .is("payload->>deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (enrolled.error) throw unavailable();
  if (!enrolled.data) throw invalid();
  const client = passwordClient();
  if (student.profile) {
    const role = await admin
      .from("profiles")
      .select("payload")
      .eq("id", student.profile)
      .maybeSingle();
    if (role.error) throw unavailable();
    if (role.data?.payload.role !== "student") throw invalid();
    const account = await linkedAccount(admin, student);
    if (account.legacy && password === "1234" && password !== student.code)
      throw invalid();
    let result;
    try {
      result = await signIn(
        client,
        account.email,
        account.managed ? studentPassword(student.id, password) : password,
      );
    } catch (error) {
      if (
        !(error instanceof AccessError) ||
        !account.legacy ||
        password !== student.code
      )
        throw error;
      const oldPassword = studentPassword(student.id, "1234");
      result = await signIn(client, account.email, oldPassword);
      if (result.user.id !== student.profile) throw invalid();
      const changed = await client.auth.updateUser({
        current_password: oldPassword,
        password: studentPassword(student.id, password),
      });
      if (changed.error) throw unavailable();
    }
    if (result.user.id !== student.profile) throw invalid();
    return result.session;
  }
  if (password !== student.code) throw invalid();
  const email = "student-" + student.id + "@classroom.invalid";
  const initial = studentPassword(student.id, password);
  const created = await admin.auth.admin.createUser({
    email,
    password: initial,
    email_confirm: true,
    app_metadata: { classroom_student: student.id, roster_password_version: 2 },
    user_metadata: { display_name: enrolled.data.payload.name },
  });
  checkProvider(created.error);
  // A concurrent first login, or a retry after a failed bind, can find an existing identity.
  if (
    created.error &&
    !["email_exists", "user_already_exists"].includes(created.error.code || "")
  )
    throw unavailable();
  const result = await signIn(client, email, initial);
  await bindAccount(admin, student, result.user);
  return result.session;
}

export async function changeStudentPassword(
  req: Request,
  current: unknown,
  next: unknown,
) {
  const { actor, db, client: admin } = await snapshot(req);
  const student = db.students.find((s) => s.profile === actor.id);
  if (
    actor.role !== "student" ||
    !student ||
    !db.student_enrollments.some(
      (e) => e.student === student.id && !e.deleted_at,
    )
  )
    throw invalid();
  if (typeof current !== "string" || !current || current.length > 200)
    throw invalid();
  if (
    typeof next !== "string" ||
    next.trim().length < 12 ||
    next.length > 200 ||
    next === current
  )
    throw new Error(
      "กรุณาตั้งรหัสผ่านใหม่ 12 ถึง 200 ตัวอักษร โดยใช้รหัสที่ต่างจากเดิม",
    );
  const account = await linkedAccount(admin, student);
  const encode = (pw: string) =>
    account.managed ? studentPassword(student.id, pw) : pw;
  const client = passwordClient();
  const { user, session } = await signIn(
    client,
    account.email,
    encode(current),
  );
  if (user.id !== actor.id) throw invalid();
  const { error } = await client.auth.updateUser({
    password: encode(next),
    current_password: encode(current),
  });
  checkProvider(error);
  if (error)
    throw new Error(
      "เปลี่ยนรหัสผ่านไม่สำเร็จ กรุณาตรวจสอบรหัสผ่านแล้วลองอีกครั้ง",
    );
  const { data } = await client.auth.getSession();
  return data.session
    ? {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      }
    : session;
}
