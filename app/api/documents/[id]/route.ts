import { sql } from "@/lib/db";
import { HttpError, parseId, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";
import { canReadPost } from "@/lib/secret";

// 올린 PDF·txt 원본. PDF 는 올린 뒤에 바뀌지 않으므로 id 만으로 오래 캐시한다.
export const GET = viewerRoute<RouteContext<"/api/documents/[id]">>("documents", async (_req, viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "Not found");
  await assertItemAccess(viewer, "documents", id);
  if (!(await canReadPost("document", id))) throw new HttpError(404, "Not found");
  const [row] = await sql<{ file: Buffer }[]>`select file from documents where id = ${id}`;
  if (!row) throw new HttpError(404, "Not found");

  const isPdf = row.file.toString("ascii", 0, 5) === "%PDF-";
  return new Response(new Uint8Array(row.file), {
    headers: {
      "Content-Type": isPdf ? "application/pdf" : "text/plain; charset=utf-8",
      "Content-Length": String(row.file.length),
      // txt 는 수정 화면에서 내용을 고칠 수 있어서 매번 확인한다
      "Cache-Control": isPdf ? "private, max-age=31536000, immutable" : "private, no-cache",
      "X-Content-Type-Options": "nosniff",
      // 주소로 바로 열어도 브라우저 PDF 뷰어 안의 스크립트가 돌지 않게 한다.
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
