import { sql } from "@/lib/db";
import { HttpError, parseId, route } from "@/lib/http";

// 직접 올린 도장 그림. 한 번 올리면 바뀌지 않으므로 오래 캐시한다.
// 회원끼리 서로의 캘린더를 구경할 수 있으므로 로그인한 회원이면 누구의 그림이든 받을 수 있다.
export const GET = route<RouteContext<"/api/stamps/[id]">>(async (_req, _user, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "Not found");

  const [row] = await sql<{ image: Buffer; pixel: boolean }[]>`
    select image, pixel from stamp_images where id = ${id}`;
  if (!row) throw new HttpError(404, "Not found");

  return new Response(new Uint8Array(row.image), {
    headers: {
      "Content-Type": row.pixel ? "image/png" : "image/webp",
      "Content-Length": String(row.image.length),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
