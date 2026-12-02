import { connection } from "next/server";
import { getAsset, isHomeAssetKey } from "@/lib/site-settings";

// 배포용: 홈 배경·대표·카드 이미지 (Settings → Home 에서 올린 WebP).
// 홈은 로그인한 사람만 보지만, 이미지는 사이트 꾸밈이라 따로 막지 않는다. ?v= 가 붙으면 오래 캐시한다.
export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  await connection();
  const key = (await ctx.params).key;
  if (!isHomeAssetKey(key)) return new Response(null, { status: 404 });
  const data = await getAsset(key);
  if (!data) return new Response(null, { status: 404 });
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
