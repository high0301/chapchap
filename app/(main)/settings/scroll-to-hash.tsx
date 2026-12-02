"use client";

import { useEffect } from "react";

/**
 * 주소의 #id 가 이 칸을 가리키면 화면에 보이게 굴린다.
 * 이 칸은 나중에 스트리밍되어 들어오므로 브라우저 기본 #이동이 놓친다 (버전 알림 → /settings#version).
 */
export function ScrollToHash({ id }: { id: string }) {
  useEffect(() => {
    if (location.hash !== `#${id}`) return;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [id]);
  return null;
}
