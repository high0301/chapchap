import { sql } from "@/lib/db";
import { HttpError, parseId, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";
import { renderGallery } from "@/lib/gallery-image";
import { canReadPost } from "@/lib/secret";
import { GALLERY_WIDTHS } from "@/lib/types";

// WORLD 이미지 한 장(world_images). 올린 뒤에는 바뀌지 않으므로 id 만으로 오래 캐시한다. ?w= 너비
type Cache = Map<string, Buffer>;
const cache: Cache = ((globalThis as { __rpWorldCache?: Cache }).__rpWorldCache ??= new Map());
const CACHE_MAX = 300;

export const GET = viewerRoute<RouteContext<"/api/world/images/[imageId]">>("world", async (req, viewer, ctx) => {
  const id = parseId((await ctx.params).imageId);
  if (!id) throw new HttpError(404, "Not found");
  await assertItemAccess(viewer, "worldImage", id);

  const w = new URL(req.url).searchParams.get("w");
  const [row] = await sql<{ image: Buffer; post_id: number | null }[]>`select image, post_id from world_images where id = ${id}`;
  if (!row) throw new HttpError(404, "Not found");
  // 읽을 수 없는 비밀글의 이미지는 주지 않는다
  if (row.post_id !== null && !(await canReadPost("world", row.post_id))) throw new HttpError(404, "Not found");

  let body: Buffer = row.image;
  if (w !== null) {
    const n = Number(w);
    if (!(GALLERY_WIDTHS as readonly number[]).includes(n)) throw new HttpError(400, "Bad size");
    const key = `${id}:${n}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = await renderGallery(row.image, n);
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(key, hit);
    }
    body = hit;
  }

  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(body.length),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
