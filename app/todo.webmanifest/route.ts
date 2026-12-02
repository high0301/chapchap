import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";

// 투두 화면 전용 manifest (app/todo/layout.tsx 에서 연결).
// id 가 기존 앱과 달라서 홈 화면에 따로 추가되고, scope 밖(/home 등)으로 가면 브라우저 바가 뜬다.
// 브라우저는 쿠키 없이 manifest 를 받으므로 로그인 검사 밖에 둔다.
const base = {
  id: "/todo",
  short_name: "할 일",
  // ?from= 은 투두만 여는 아이콘으로 열렸다는 표시다 (install-button.tsx 가 안내를 숨기는 데 쓴다).
  start_url: "/todo?from=app",
  scope: "/todo",
  display: "standalone",
  icons: [
    { src: "/icons/todo/192", sizes: "192x192", type: "image/png" },
    { src: "/icons/todo/512", sizes: "512x512", type: "image/png" },
  ],
} satisfies MetadataRoute.Manifest;

export async function GET() {
  // 이름·색은 Settings 에서 정한다 (배포용)
  await connection();
  const { title, theme } = await getSiteSettings();
  const manifest: MetadataRoute.Manifest = {
    ...base,
    name: `할 일 · ${title}`,
    background_color: theme.paper,
    theme_color: theme.paper,
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
