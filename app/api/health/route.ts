import { sql } from "@/lib/db";

// 배포 플랫폼 헬스체크용. DB 까지 응답해야 200.
export async function GET() {
  try {
    await sql`select 1`;
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
