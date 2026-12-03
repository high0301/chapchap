import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { getSiteSettings, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH, type SiteSettingsWithLogo } from "@/lib/site-settings";
import { siteDescription } from "@/lib/site-settings-shared";
import { ThemeColor } from "./theme-color";
import "./globals.css";
import "./theme.css";

const pretendard = localFont({
  src: "../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

// 사이트 제목·설명·링크 미리보기는 Settings 에서 정한다 (배포용). 빌드 때는 DB 가 없으므로 요청 시점에 읽는다.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const [settings, origin] = await Promise.all([getSiteSettings(), requestOrigin()]);
  const { title } = settings;
  const description = siteDescription(settings);
  const { large, ...image } = previewImage(settings);
  return {
    ...metadata,
    // 링크 미리보기 그림 주소는 절대 주소여야 한다. 사이트 주소는 사용자마다 달라 요청 주소에서 얻는다.
    metadataBase: origin ? new URL(origin) : undefined,
    title,
    description,
    appleWebApp: { ...metadata.appleWebApp, title },
    openGraph: { type: "website", siteName: title, title, description, locale: "ko_KR", images: [image] },
    twitter: { card: large ? "summary_large_image" : "summary", title, description, images: [image.url] },
  };
}

/**
 * 링크 미리보기 그림: Settings 에서 올린 미리보기 이미지(1200×630 JPEG), 없으면 홈 대표 이미지(WebP),
 * 그것도 없으면 홈 화면 아이콘(PNG, 로고를 테마 색 바탕에 얹은 것).
 * 올린 로고를 그대로 쓰지 않는 까닭: 기본 로고는 SVG 라 미리보기에 안 나오고, 올린 로고는 바탕이 투명하다.
 */
function previewImage(s: SiteSettingsWithLogo) {
  if (s.ogImageVersion) {
    return { url: `/og-image?v=${s.ogImageVersion}`, width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT, alt: s.title, large: true };
  }
  if (s.homeImageVersion) return { url: `/site-asset/home_image?v=${s.homeImageVersion}`, alt: s.title, large: true };
  return { url: "/icons/512", width: 512, height: 512, alt: s.title, large: false };
}

/** 지금 요청의 사이트 주소 (Railway 등 앞단 프록시가 넘겨 준 값을 먼저 본다) */
async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host")?.split(",")[0].trim() || h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() || (/^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

const metadata = {
  title: "사이트 제목",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    noimageindex: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
  appleWebApp: { capable: true, title: "사이트 제목", statusBarStyle: "default" as const },
} satisfies Metadata;

// 주소창 색(theme-color)은 Settings 의 바탕색을 따른다. viewport 는 스트리밍되지 않아 DB 를 읽으면 화면 전체가
// 기다리게 되므로, 여기에는 넣지 않고 <SiteThemeColor /> 가 스트리밍으로 받아 <head> 에 넣는다 (app/theme-color.tsx).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

async function SiteThemeColor() {
  await connection();
  const { theme } = await getSiteSettings();
  return <ThemeColor color={theme.paper} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} h-full`}>
      <head>
        {/* Settings 에서 고른 테마 색 (app/site-theme.css/route.ts). 그리기 전에 받아야 색이 바뀌어 보이지 않는다. */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/site-theme.css" precedence="default" />
      </head>
      <body className="min-h-full">
        {children}
        <div className="intro-veil" aria-hidden />
        <Suspense fallback={null}>
          <SiteThemeColor />
        </Suspense>
      </body>
    </html>
  );
}
