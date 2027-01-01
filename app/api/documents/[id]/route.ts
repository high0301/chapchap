import { sql } from "@/lib/db";
import { HTML_VIEW_CSP, renderHtmlDocument } from "@/lib/html-document";
import { HttpError, parseId, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";
import { canReadPost } from "@/lib/secret";
import type { DocumentKind } from "@/lib/types";

// 올린 PDF·txt·HTML 원본. HTML 에 ?view 를 붙이면 문서 화면의 iframe 에 그릴 모양으로 다듬어 준다.
// PDF 는 올린 뒤에 바뀌지 않으므로 id 만으로 오래 캐시한다.
export const GET = viewerRoute<RouteContext<"/api/documents/[id]">>("documents", async (req, viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "Not found");
  await assertItemAccess(viewer, "documents", id);
  if (!(await canReadPost("document", id))) throw new HttpError(404, "Not found");
  const [row] = await sql<{ file: Buffer; kind: DocumentKind }[]>`select file, kind from documents where id = ${id}`;
  if (!row) throw new HttpError(404, "Not found");

  if (row.kind === "html" && new URL(req.url).searchParams.has("view")) {
    return new Response(renderHtmlDocument(row.file.toString("utf8")), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": HTML_VIEW_CSP,
      },
    });
  }

  const isPdf = row.kind === "pdf";
  return new Response(new Uint8Array(row.file), {
    headers: {
      "Content-Type": isPdf ? "application/pdf" : row.kind === "html" ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
      "Content-Length": String(row.file.length),
      // txt 는 수정 화면에서 내용을 고칠 수 있어서 매번 확인한다
      "Cache-Control": isPdf ? "private, max-age=31536000, immutable" : "private, no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      // 주소로 바로 열어도 브라우저 PDF 뷰어나 HTML 안의 스크립트가 돌지 않게 한다.
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
