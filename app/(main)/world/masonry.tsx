"use client";

import { Children, useSyncExternalStore, type ReactNode } from "react";

// 화면 너비별 단 수: md 미만 2, xl 미만 3, 그 이상 4
const MD = "(min-width: 768px)";
const XL = "(min-width: 1280px)";

function subscribe(onChange: () => void) {
  const queries = [MD, XL].map((q) => window.matchMedia(q));
  queries.forEach((m) => m.addEventListener("change", onChange));
  return () => queries.forEach((m) => m.removeEventListener("change", onChange));
}
const columnCount = () => (window.matchMedia(XL).matches ? 4 : window.matchMedia(MD).matches ? 3 : 2);

/**
 * 높이가 다른 카드를 쌓는 벽돌 배치. 앞의 것부터 왼쪽→오른쪽으로 한 줄씩 채워서,
 * 목록 순서(중요도·최신순)가 왼쪽 위에서부터 가로로 읽힌다.
 */
export function Masonry({ children }: { children: ReactNode }) {
  const n = useSyncExternalStore(subscribe, columnCount, () => 3);
  const items = Children.toArray(children);
  const columns = Array.from({ length: n }, (_, c) => items.filter((_, i) => i % n === c));
  return (
    <div className="flex items-start gap-4">
      {columns.map((col, c) => (
        <ul key={c} className="flex min-w-0 flex-1 flex-col gap-4">
          {col}
        </ul>
      ))}
    </div>
  );
}
