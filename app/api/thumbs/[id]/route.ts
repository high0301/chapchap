import { sql } from "@/lib/db";
import { HttpError, parseId, viewerRoute } from "@/lib/http";
import { canReadPost } from "@/lib/secret";
import { assertItemAccess } from "@/lib/spaces";
import { findThumb, THUMB_SPACE_KIND } from "@/lib/thumbs";

async function thumbOf(ctx: RouteContext<"/api/thumbs/[id]">) {
  const id = parseId((await ctx.params).id);
  const thumb = id ? await findThumb(id) : null;
  return thumb && { id, ...thumb };
}

// 섬네일 리스트의 글 섬네일. 그 글이 있는 게시판을 볼 수 있는 사람에게만 준다.
// 그림을 바꾸면 id 도 달라지므로 오래 캐시한다.
export const GET = viewerRoute<RouteContext<"/api/thumbs/[id]">>(
  async (ctx) => {
    const thumb = await thumbOf(ctx);
    return thumb ? THUMB_SPACE_KIND[thumb.kind] : "home";
  },
  async (_req, viewer, ctx) => {
    const thumb = await thumbOf(ctx);
    if (!thumb) throw new HttpError(404, "Not found");
    await assertItemAccess(viewer, THUMB_SPACE_KIND[thumb.kind], thumb.postId);
    // 읽을 수 없는 비밀글의 섬네일은 없는 것처럼 답한다
    if (!(await canReadPost(thumb.kind, thumb.postId))) throw new HttpError(404, "Not found");
    const [row] = await sql<{ image: Buffer }[]>`select image from post_thumbs where id = ${thumb.id}`;
    if (!row) throw new HttpError(404, "Not found");
    return new Response(new Uint8Array(row.image), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(row.image.length),
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  },
);
