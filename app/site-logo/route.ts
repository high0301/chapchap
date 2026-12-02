import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { getLogo } from "@/lib/site-settings";

// 배포용: 사이트 로고. Settings 에서 올린 PNG, 없으면 기본 로고(public/logo.svg).
// 사이드바(/site-theme.css 의 .site-logo)와 아이콘이 쓴다. 로그인 전 화면에서도 보여야 해서 로그인 검사 밖에 둔다.
// 주소 뒤 ?v= 는 로고가 바뀔 때마다 달라지므로, 붙어 있으면 오래 캐시한다.
export async function GET(req: Request) {
  await connection();
  const versioned = new URL(req.url).searchParams.has("v");
  const cacheControl = versioned ? "public, max-age=31536000, immutable" : "no-cache";
  const logo = await getLogo();
  if (logo) {
    return new Response(new Uint8Array(logo), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": cacheControl,
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }
  const svg = await readFile(path.join(process.cwd(), "public", "logo.svg"));
  return new Response(new Uint8Array(svg), {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "no-cache",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
