import { connection } from "next/server";
import { FONT_KEY, getAsset, sniffFont } from "@/lib/site-settings";

// 배포용: Settings → Site 에서 올린 글꼴 (/site-theme.css 의 @font-face 가 부른다).
// 로그인 화면에서도 써야 해서 로그인 검사 밖에 둔다. ?v= 가 붙으면 오래 캐시한다.
export async function GET(req: Request) {
  await connection();
  const data = await getAsset(FONT_KEY);
  const type = data && sniffFont(data);
  if (!data || !type) return new Response(null, { status: 404 });
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
