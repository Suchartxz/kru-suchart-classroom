import { snapshot, failure } from "@/lib/server";
import { check } from "@/lib/domain";
export async function POST(req: Request) {
  try {
    const { actor, client } = await snapshot(req);
    check(actor.role === "admin", "เฉพาะผู้ดูแลระบบ");
    const { email, name } = await req.json();
    check(
      typeof email === "string" &&
        email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      "ตรวจสอบอีเมลอีกครั้ง",
    );
    const { error } = await client.auth.admin.inviteUserByEmail(email, {
      data: { display_name: String(name || "สมาชิกโรงเรียน").slice(0, 200) },
    });
    check(!error, "ส่งคำเชิญไม่สำเร็จ กรุณาตรวจสอบอีเมลและการตั้งค่า");
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
