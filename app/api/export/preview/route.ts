import { getExportPreviews, parseExportIds } from "@/lib/export/server";
import { json, route } from "@/lib/http";

// ?ids=1,2,3 : 그 로그들만 · 없으면 전체 로그 (목록에서 고르는 창)
export const GET = route(async (req) => {
  const ids = parseExportIds(new URL(req.url).searchParams.get("ids"), { max: 500 });
  return json({ logs: await getExportPreviews(ids) });
});
