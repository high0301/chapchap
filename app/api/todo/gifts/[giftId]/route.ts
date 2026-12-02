import { sql } from "@/lib/db";
import { HttpError, parseId, route } from "@/lib/http";

// 준비해 둔 선물 이미지. 받을 사람이 미리 보지 못하도록, 준비한 사람에게만 준다.
export const GET = route<RouteContext<"/api/todo/gifts/[giftId]">>(async (_req, user, ctx) => {
  const id = parseId((await ctx.params).giftId);
  if (!id) throw new HttpError(404, "Not found");
  const [row] = await sql<{ image: Buffer }[]>`select image from todo_gifts where id = ${id} and author_id = ${user.id}`;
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
});
