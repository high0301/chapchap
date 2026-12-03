import { connection } from "next/server";
import { getAsset, OG_IMAGE_KEY } from "@/lib/site-settings";

// 배포용: 링크 미리보기 이미지 (Settings → Link Preview 에서 올린 1200×630 JPEG).
// 메신저·SNS 의 미리보기 봇은 로그인하지 않으므로 로그인 검사 밖에 둔다. ?v= 가 붙으면 오래 캐시한다.
export async function GET(req: Request) {
  await connection();
  const data = await getAsset(OG_IMAGE_KEY);
  if (!data) return new Response(null, { status: 404 });
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
