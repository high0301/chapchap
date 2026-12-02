import { sql } from "@/lib/db";
import { HttpError, parseId, route } from "@/lib/http";

// 투두 캐릭터 이미지. 바꾸면 주소의 ?v= 가 달라지므로 오래 캐시한다.
export const GET = route<RouteContext<"/api/todo/images/[imageId]">>(async (_req, _user, ctx) => {
  const id = parseId((await ctx.params).imageId);
  if (!id) throw new HttpError(404, "Not found");

  const [row] = await sql<{ image: Buffer }[]>`select image from todo_character_images where id = ${id}`;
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
