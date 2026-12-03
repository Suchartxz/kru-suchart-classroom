import { service } from "@/lib/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { data, error } = await service()
      .from("school_settings")
      .select("payload")
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return Response.json(
      { password: data?.payload?.login === "อีเมลและรหัสผ่าน" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { password: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
