"use client";

import { useEffect } from "react";

/**
 * 주소창 색(<meta name="theme-color">)을 Settings 의 바탕색으로 맞춘다.
 * viewport 의 themeColor 로 주면 DB 를 읽는 동안 화면 전체가 기다리므로, 스트리밍으로 받은 값을 <head> 에 직접 넣는다.
 * (스트리밍된 <meta> 는 <body> 에 남아 브라우저가 읽지 않을 수 있다)
 */
export function ThemeColor({ color }: { color: string }) {
  useEffect(() => {
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.append(meta);
    }
    meta.content = color;
  }, [color]);
  return null;
}
