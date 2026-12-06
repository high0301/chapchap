import { buildExportPdf, parseExportIds } from "@/lib/export/server";
import { EXPORT_MAX, parseExportKind, readExportOptions } from "@/lib/export/shared";
import { HttpError, route } from "@/lib/http";

// ?ids=1,2,3 : 고른 글들을 내려준다. 로그는 PDF 한 파일, 아카이브는 여러 글이면 글마다 PDF 를 담은 ZIP.
// &kind=board : 아카이브 글 (없으면 LOG 의 로그)
// 함께 담을 것(로그: bookmarks, 아카이브: memos·comments)은 =0 이면 뺀다 (기본은 포함)
export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  const kind = parseExportKind(params.get("kind"));
  const ids = parseExportIds(params.get("ids"), { max: EXPORT_MAX });
  if (!ids) throw new HttpError(400, "내보낼 글을 고르세요.");
  const { body, filename, type } = await buildExportPdf(kind, ids, readExportOptions(kind, params));
  const ascii = `${kind === "board" ? "archive" : "logs"}.${type === "application/zip" ? "zip" : "pdf"}`;
  return new Response(body, {
    headers: {
      "Content-Type": type,
      // 한글 파일 이름은 filename* 로, 옛 브라우저용 filename 은 ASCII 로
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
});
