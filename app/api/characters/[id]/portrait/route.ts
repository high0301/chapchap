import { sql } from "@/lib/db";
import { anySection, HttpError, parseId, viewerRoute } from "@/lib/http";
import { PORTRAIT_WIDTHS, renderPortrait } from "@/lib/image";

type Cache = Map<string, Buffer>;
const cache: Cache = ((globalThis as { __rpPortraitCache?: Cache }).__rpPortraitCache ??= new Map());
const CACHE_MAX = 60;

// 캐릭터 이미지는 프로필·로그 등 여러 메뉴에서 보이므로, 방문자는 그 중 하나라도 열려 있으면 받는다.
export const GET = viewerRoute<RouteContext<"/api/characters/[id]/portrait">>(anySection("profile", "log", "board", "world"), async (req, _viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "Not found");

  const w = new URL(req.url).searchParams.get("w");
  const width = w === null ? null : Number(w);
  if (width !== null && !(PORTRAIT_WIDTHS as readonly number[]).includes(width)) {
    throw new HttpError(400, "Bad width");
  }

  const [row] = await sql<{ portrait: Buffer | null; updated_at: Date }[]>`
    select portrait, updated_at from characters where id = ${id}`;
  if (!row?.portrait) throw new HttpError(404, "Not found");

  let body: Buffer = row.portrait;
  if (width !== null) {
    const key = `${id}:${row.updated_at.getTime()}:${width}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = await renderPortrait(row.portrait, width);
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
