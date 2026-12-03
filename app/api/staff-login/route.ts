import { AccessError, failure, service } from "@/lib/server";
import { passwordClient } from "@/lib/student-auth";

export async function POST(req: Request) {
  try {
    const invalid = () =>
      new AccessError("ชื่อผู้ใช้หรือรหัสผ่านครูไม่ถูกต้อง");
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 4096
    )
      throw invalid();
    const raw = await req.text();
    if (raw.length > 4096) throw invalid();
    const { login, password } = JSON.parse(raw);
    if (
      typeof login !== "string" ||
      !login.trim() ||
      login.length > 100 ||
      typeof password !== "string" ||
      !password ||
      password.length > 200
    )
      throw invalid();
    const admin = service();
    const { data: profile, error } = await admin
      .from("profiles")
      .select("payload")
      .eq("payload->>username", login.trim().toLowerCase())
      .in("payload->>role", ["admin", "teacher"])
      .maybeSingle();
    if (error) throw new Error("ตรวจสอบบัญชีครูไม่ได้ กรุณาลองใหม่");
    if (!profile) throw invalid();
    const { data: account, error: lookupError } =
      await admin.auth.admin.getUserById(profile.payload.id);
    if (
      lookupError ||
      !account.user?.email ||
      account.user.app_metadata.classroom_student !== undefined
    )
      throw invalid();
    const { data, error: signInError } =
      await passwordClient().auth.signInWithPassword({
        email: account.user.email,
        password,
      });
    if (signInError?.status === 429)
      throw new Error(
        "ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่",
      );
    if (signInError || !data.session || data.user.id !== profile.payload.id)
      throw invalid();
    return Response.json(
      {
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
