import { getExportPreviews, parseExportIds } from "@/lib/export/server";
import { parseExportKind } from "@/lib/export/shared";
import { json, route } from "@/lib/http";

// ?ids=1,2,3 : 그 글들만 · 없으면 전체 (목록에서 고르는 창)
// &kind=board : 아카이브 글 (없으면 LOG 의 로그)
export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  const ids = parseExportIds(params.get("ids"), { max: 500 });
  return json({ items: await getExportPreviews(parseExportKind(params.get("kind")), ids) });
});
