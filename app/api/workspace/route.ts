import { snapshot, mutate, failure } from "@/lib/server";
import { scope } from "@/lib/model";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const { db, actor, revision } = await snapshot(req);
    return Response.json(
      { db: scope(db, actor), actor, revision },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    if (Number(req.headers.get("content-length")) > 4_000_000)
      throw new Error("ข้อมูลเกินขนาดที่กำหนด");
    const raw = await req.text();
    if (raw.length > 4_000_000) throw new Error("ข้อมูลเกินขนาดที่กำหนด");
    const { command, revision } = JSON.parse(raw);
    return Response.json(await mutate(req, command, revision));
  } catch (e) {
    return failure(e);
  }
}
