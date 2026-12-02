import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";
import "./globals.css";
import "./theme.css";

const pretendard = localFont({
  src: "../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

// 사이트 제목은 Settings 에서 정한다 (배포용). 빌드 때는 DB 가 없으므로 요청 시점에 읽는다.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { title } = await getSiteSettings();
  return { ...metadata, title, appleWebApp: { ...metadata.appleWebApp, title } };
}

const metadata = {
  title: "사이트 제목",
  description: "RP log",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    noimageindex: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
  appleWebApp: { capable: true, title: "사이트 제목", statusBarStyle: "default" as const },
} satisfies Metadata;

export const viewport: Viewport = {
  themeColor: "#fbf8f2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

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
      </body>
    </html>
  );
}
