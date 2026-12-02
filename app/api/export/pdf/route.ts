import { buildLogsPdf, parseExportIds } from "@/lib/export/server";
import { EXPORT_MAX_LOGS } from "@/lib/export/shared";
import { HttpError, route } from "@/lib/http";

// ?ids=1,2,3 : 고른 로그들을 PDF 한 파일로 내려준다.
// &bookmarks=0 : 책갈피와 메모를 빼고 본문만 (기본은 포함)
export const GET = route(async (req) => {
  const ids = parseExportIds(new URL(req.url).searchParams.get("ids"), { max: EXPORT_MAX_LOGS });
  if (!ids) throw new HttpError(400, "내보낼 로그를 고르세요.");
  const bookmarks = new URL(req.url).searchParams.get("bookmarks") !== "0";
  const { pdf, filename } = await buildLogsPdf(ids, { bookmarks });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      // 한글 파일 이름은 filename* 로, 옛 브라우저용 filename 은 ASCII 로
      "Content-Disposition": `attachment; filename="logs.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
});
