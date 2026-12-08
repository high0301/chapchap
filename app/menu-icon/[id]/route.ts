import { connection } from "next/server";
import { getAsset, isSvg, menuIconKey } from "@/lib/site-settings";

// 배포용: Settings → 메뉴에서 게시판마다 올린 아이콘. 사이드바가 CSS 그림(mask·background)으로 쓴다.
// 방문자 화면의 사이드바에도 나오므로 로그인 검사 밖에 둔다. SVG 안의 스크립트는 sandbox 로 막는다.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response(null, { status: 404 });
  const data = await getAsset(menuIconKey(id));
  if (!data) return new Response(null, { status: 404 });
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": isSvg(data) ? "image/svg+xml" : "image/png",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
