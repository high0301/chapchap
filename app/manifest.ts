import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";

// iOS 에서 푸시를 받으려면 홈 화면에 추가(PWA 설치)해야 한다.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // 이름·색은 Settings 에서 정한다 (배포용). 빌드 때는 DB 가 없으므로 요청 시점에 읽는다.
  await connection();
  const { title, theme } = await getSiteSettings();
  return {
    name: title,
    short_name: title,
    start_url: "/home",
    display: "standalone",
    background_color: theme.paper,
    theme_color: theme.paper,
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
    ],
    // 이 앱의 범위(scope)가 사이트 전체라 /todo 도 안에 들어간다. 그래서 이 앱을 설치한 안드로이드에서는
    // Chrome 이 투두 전용 앱(/todo.webmanifest)을 이미 설치된 것으로 보고 설치 창을 띄우지 않는다.
    // 대신 앱 아이콘을 길게 누르면 나오는 바로가기로 투두를 열고, 그걸 홈 화면에 끌어다 놓을 수 있게 한다.
    shortcuts: [
      {
        name: "할 일",
        short_name: "할 일",
        url: "/todo?from=shortcut",
        icons: [{ src: "/icons/todo/192", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
