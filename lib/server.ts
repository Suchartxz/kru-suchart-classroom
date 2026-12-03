import "server-only";
import { createClient } from "@supabase/supabase-js";
import { type DB, type Actor, type Command, tables, scope } from "./model";
import { applyCommand, check } from "./domain";
export const service = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key =
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};
export class AccessError extends Error {}
export async function identity(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) throw new AccessError("กรุณาเข้าสู่ระบบ");
  const client = service();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new AccessError("หมดเวลาเข้าสู่ระบบ");
  return {
    client,
    id: data.user.id,
    studentId: data.user.app_metadata.classroom_student,
  };
}
export async function snapshot(req: Request) {
  const { id, client, studentId } = await identity(req);
  const { data, error } = await client.rpc("classroom_snapshot");
  if (error)
    throw new Error("อ่านฐานข้อมูลไม่ได้ กรุณาตรวจสอบการติดตั้งฐานข้อมูล");
  const db = data.db as DB;
  const p = db.profiles.find((x) => x.id === id);
  if (!p) throw new AccessError("ไม่พบสิทธิ์บัญชี");
  if (
    studentId !== undefined &&
    (p.role !== "student" ||
      !db.students.some((s) => s.id === studentId && s.profile === id) ||
      !db.student_enrollments.some(
        (e) => e.student === studentId && !e.deleted_at,
      ))
  )
    throw new AccessError("ไม่พบการลงทะเบียนเรียนของบัญชีนี้");
  const actor: Actor = { id, name: p.name, role: p.role };
  return { client, db, actor, revision: data.revision as number };
}
export function changes(before: DB, after: DB) {
  return Object.fromEntries(
    tables.map((t) => {
      const old = new Map(before[t].map((x) => [x.id, JSON.stringify(x)])),
        ids = new Set(after[t].map((x) => x.id));
      return [
        t,
        {
          remove: before[t].filter((x) => !ids.has(x.id)).map((x) => x.id),
          save: after[t].filter((x) => JSON.stringify(x) !== old.get(x.id)),
        },
      ];
    }),
  );
}
export async function mutate(req: Request, command: Command, expected: number) {
  const { db, actor, revision, client } = await snapshot(req);
  check(revision === expected, "ข้อมูลมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่");
  const next = structuredClone(db);
  const result = applyCommand(next, actor, command);
  const { data, error } = await client.rpc("classroom_commit", {
    expected: revision,
    changes: changes(db, next),
  });
  if (error)
    throw new Error(
      "บันทึกไม่สำเร็จ ข้อมูลอาจซ้ำหรืออ้างถึงรายการที่ไม่มีอยู่",
    );
  check(data, "ข้อมูลมีการเปลี่ยนแปลง กรุณารีเฟรชแล้วลองใหม่");
  return { db: scope(next, actor), actor, revision: revision + 1, result };
}
export function failure(e: unknown) {
  return Response.json(
    { error: e instanceof Error ? e.message : "เกิดข้อผิดพลาด" },
    {
      status: e instanceof AccessError ? 401 : 400,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
