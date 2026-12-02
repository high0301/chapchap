"use client";

import dynamic from "next/dynamic";

// pdf.js 는 브라우저에서만 돌아가므로 서버 렌더링을 건너뛴다.
export const PdfViewer = dynamic(() => import("./pdf-pages").then((m) => m.PdfPages), {
  ssr: false,
  loading: () => <Status>불러오는 중…</Status>,
});

export function Status({ children, danger }: { children: React.ReactNode; danger?: boolean }) {
  return <p className={`py-24 text-center text-sm ${danger ? "text-danger" : "text-muted"}`}>{children}</p>;
}
