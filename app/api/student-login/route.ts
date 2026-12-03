import { studentLogin, changeStudentPassword } from "@/lib/student-auth";
import { failure } from "@/lib/server";

export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw new Error("รูปแบบคำขอไม่ถูกต้อง");
    if (Number(req.headers.get("content-length")) > 4096)
      throw new Error("ข้อมูลเกินขนาด");
    const raw = await req.text();
    if (raw.length > 4096) throw new Error("ข้อมูลเกินขนาด");
    const fields = JSON.parse(raw);
    let session;
    if (fields.action === "login")
      session = await studentLogin(fields.login, fields.password);
    else if (fields.action === "changePassword")
      session = await changeStudentPassword(
        req,
        fields.currentPassword,
        fields.newPassword,
      );
    else throw new Error("คำขอไม่ถูกต้อง");
    return Response.json(
      { session },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
