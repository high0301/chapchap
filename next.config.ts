import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// 'unsafe-inline' 스크립트는 Next.js 의 인라인 부트스트랩 스크립트 때문에 필요하다.
// 사용자 입력은 전부 React 텍스트로만 렌더링되므로(HTML 미허용) XSS 표면은 작다.
// BGM 의 유튜브 곡은 유튜브 공식 IFrame Player API 로 튼다 (app/(main)/bgm-player.tsx):
// API 스크립트(www.youtube.com), 개인정보 보호 모드 플레이어(www.youtube-nocookie.com), 설정 화면 썸네일(i.ytimg.com).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.youtube.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  // 'self' 는 올린 HTML 문서를 그리는 iframe (/api/documents/[id]?view)
  "frame-src 'self' https://www.youtube-nocookie.com",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  // next dev 가 루트에 AGENTS.md 를 만들지 않게 한다 (AI 문서는 .claude/ 에 둔다)
  agentRules: false,
  partialPrefetching: true,
  output: "standalone",
  poweredByHeader: false,
  // PDF 내보내기가 런타임에 읽는 한글 폰트 (lib/export/pdf-document.tsx)
  outputFileTracingIncludes: {
    "/api/export/pdf": ["./node_modules/pretendard/dist/public/static/alternative/Pretendard-{Regular,SemiBold,Bold}.ttf"],
    // PDF 뷰어가 읽어 가는 pdf.js 글꼴 자료 (app/pdfjs/[...path]/route.ts)
    "/pdfjs/[...path]": ["./node_modules/pdfjs-dist/{cmaps,standard_fonts}/*"],
  },
  experimental: {
    serverActions: {
      // PDF 업로드(100MB, lib/types.ts DOCUMENT_MAX_BYTES) + 폼 필드 여유분
      bodySizeLimit: "101mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        // 메뉴 아이콘(SVG)은 아래 sandbox CSP 를, 올린 문서 파일(/api/documents/숫자)은 라우트가 직접 거는 더 좁은 CSP 를 쓴다.
        // 이 CSP 를 같이 걸면 이쪽이 이겨서, 주소로 바로 연 SVG·HTML 안의 스크립트가 돈다.
        source: "/:path((?!menu-icon/|api/documents/\\d+/?$).*)",
        headers: [{ key: "Content-Security-Policy", value: csp }],
      },
      {
        source: "/menu-icon/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; style-src 'unsafe-inline'; sandbox" }],
      },
      {
        // 문서 파일은 X-Frame-Options 도 라우트가 정한다 (HTML 보기는 앱 안의 iframe 에 그린다)
        source: "/:path((?!api/documents/\\d+/?$).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // HTML 메타 태그가 닿지 않는 이미지·API 응답까지 검색 색인에서 뺀다
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, noimageindex" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
