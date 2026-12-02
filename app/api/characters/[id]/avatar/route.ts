import { sql } from "@/lib/db";
import { anySection, HttpError, parseId, viewerRoute } from "@/lib/http";
import { AVATAR_SIZES, renderAvatar } from "@/lib/image";

// 줄인 결과는 메모리에 잠깐 들고 있는다 (사용자 둘이라 몇 개 안 된다).
type Cache = Map<string, Buffer>;
const cache: Cache = ((globalThis as { __rpAvatarCache?: Cache }).__rpAvatarCache ??= new Map());
const CACHE_MAX = 300;

// 캐릭터 이미지는 프로필·로그 등 여러 메뉴에서 보이므로, 방문자는 그 중 하나라도 열려 있으면 받는다.
export const GET = viewerRoute<RouteContext<"/api/characters/[id]/avatar">>(anySection("profile", "log", "board", "world"), async (req, _viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "Not found");

  const s = new URL(req.url).searchParams.get("s");
  const size = s === null ? null : Number(s);
  if (size !== null && !(AVATAR_SIZES as readonly number[]).includes(size)) {
    throw new HttpError(400, "Bad size");
  }

  const [row] = await sql<{ avatar: Buffer | null; avatar_type: string | null; updated_at: Date }[]>`
    select avatar, avatar_type, updated_at from characters where id = ${id}`;
  if (!row?.avatar || !row.avatar_type) throw new HttpError(404, "Not found");

  let body: Buffer = row.avatar;
  let type = row.avatar_type;
  if (size !== null) {
    const key = `${id}:${row.updated_at.getTime()}:${size}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = await renderAvatar(row.avatar, size);
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(key, hit);
    }
    body = hit;
    type = "image/webp";
  }

  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(body.length),
      // URL 에 ?v=수정시각 이 붙으므로 오래 캐시해도 된다. 로그인 사용자 전용이라 private.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
