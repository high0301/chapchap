import { sql } from "@/lib/db";
import { HttpError, parseId, viewerRoute } from "@/lib/http";

// 커스텀 이모지 이미지. 한 번 올린 이미지는 바뀌지 않으므로(바꾸려면 지우고 새로 올림) id 만으로 오래 캐시한다.
export const GET = viewerRoute<RouteContext<"/api/emojis/[id]">>("home", async (_req, _viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "Not found");
  const [row] = await sql<{ image: Buffer }[]>`select image from custom_emojis where id = ${id}`;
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
