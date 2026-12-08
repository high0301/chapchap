import { createHash } from "node:crypto";
import { connection } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";
import { fontCss, logoCss, themeCss } from "@/lib/site-settings-shared";

// 배포용: Settings 에서 고른 테마 색. 루트 레이아웃의 <link> 로 불러서, 페이지가 그려지기 전에 색이 정해진다.
// (페이지 안에 넣으면 빌드 때 DB 가 없어 기본색이 먼저 보였다가 바뀐다)
// 로그인 화면에서도 써야 해서 로그인 검사 밖에 둔다 (proxy.ts). 색, 로고·글꼴 주소 말고는 담지 않는다.
export async function GET(req: Request) {
  await connection();
  const s = await getSiteSettings();
  const css = fontCss(s.fontVersion) + themeCss(s.theme) + logoCss(s.logoVersion, s.logoTint);
  const etag = `"${createHash("sha1").update(css).digest("base64url")}"`;
  const headers = {
    "Content-Type": "text/css; charset=utf-8",
    "Cache-Control": "no-cache",
    ETag: etag,
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(css, { headers });
}
