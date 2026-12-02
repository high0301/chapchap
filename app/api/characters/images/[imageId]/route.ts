import { sql } from "@/lib/db";
import { anySection, HttpError, parseId, viewerRoute } from "@/lib/http";
import { AVATAR_SIZES, PORTRAIT_WIDTHS, renderAvatar, renderPortrait } from "@/lib/image";

// 캐릭터 추가 이미지. 한 번 올린 이미지는 바뀌지 않으므로(바꾸려면 지우고 새로 올림) id 만으로 오래 캐시한다.
// ?s= 프로필(정사각) 크기, ?w= 스탠딩 너비
type Cache = Map<string, Buffer>;
const cache: Cache = ((globalThis as { __rpCharImageCache?: Cache }).__rpCharImageCache ??= new Map());
const CACHE_MAX = 200;

// 캐릭터 이미지는 프로필·로그 등 여러 메뉴에서 보이므로, 방문자는 그 중 하나라도 열려 있으면 받는다.
export const GET = viewerRoute<RouteContext<"/api/characters/images/[imageId]">>(anySection("profile", "log", "board", "world"), async (req, _viewer, ctx) => {
  const id = parseId((await ctx.params).imageId);
  if (!id) throw new HttpError(404, "Not found");

  const params = new URL(req.url).searchParams;
  const s = params.get("s");
  const w = params.get("w");

  const [row] = await sql<{ kind: "standing" | "profile"; image: Buffer }[]>`
    select kind, image from character_images where id = ${id}`;
  if (!row) throw new HttpError(404, "Not found");

  let body: Buffer = row.image;
  const size = row.kind === "profile" ? s : w;
  if (size !== null) {
    const n = Number(size);
    const allowed: readonly number[] = row.kind === "profile" ? AVATAR_SIZES : PORTRAIT_WIDTHS;
    if (!allowed.includes(n)) throw new HttpError(400, "Bad size");
    const key = `${id}:${n}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = row.kind === "profile" ? await renderAvatar(row.image, n) : await renderPortrait(row.image, n);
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
