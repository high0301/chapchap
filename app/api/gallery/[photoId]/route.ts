import { sql } from "@/lib/db";
import { anySection, HttpError, parseId, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";
import { renderGallery } from "@/lib/gallery-image";
import { canReadPost } from "@/lib/secret";
import { GALLERY_WIDTHS } from "@/lib/types";

// 갤러리 이미지 한 장(gallery_photos). 올린 뒤에는 바뀌지 않으므로 id 만으로 오래 캐시한다. ?w= 너비
type Cache = Map<string, Buffer>;
const cache: Cache = ((globalThis as { __rpGalleryCache?: Cache }).__rpGalleryCache ??= new Map());
const CACHE_MAX = 300;

// 갤러리와 로그(이어진 이미지 묶음)에서 보인다. 가리기 해 둔 게시물은 설정에서 허용한 방문자에게만 준다.
export const GET = viewerRoute<RouteContext<"/api/gallery/[photoId]">>(anySection("gallery", "log"), async (req, viewer, ctx) => {
  const id = parseId((await ctx.params).photoId);
  if (!id) throw new HttpError(404, "Not found");
  await assertItemAccess(viewer, "galleryPhoto", id);

  const w = new URL(req.url).searchParams.get("w");
  const [row] = await sql<{ image: Buffer; blur: boolean; image_id: number }[]>`
    select p.image, g.blur, g.id as image_id from gallery_photos p join gallery_images g on g.id = p.image_id where p.id = ${id}`;
  if (!row || (row.blur && !viewer.showBlurred)) throw new HttpError(404, "Not found");
  // 읽을 수 없는 비밀 게시물의 이미지는 주지 않는다
  if (!(await canReadPost("gallery", row.image_id))) throw new HttpError(404, "Not found");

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
