import { sql } from "@/lib/db";
import { HttpError, parseId, route } from "@/lib/http";

// 받은 선물 이미지. 받은 기록은 두 사람 모두 볼 수 있다. 한 번 받으면 바뀌지 않으므로 오래 캐시한다.
export const GET = route<RouteContext<"/api/todo/received/[receivedId]">>(async (_req, _user, ctx) => {
  const id = parseId((await ctx.params).receivedId);
  if (!id) throw new HttpError(404, "Not found");
  const [row] = await sql<{ image: Buffer | null }[]>`select image from todo_received_gifts where id = ${id}`;
  if (!row?.image) throw new HttpError(404, "Not found");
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
