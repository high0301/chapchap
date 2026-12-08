"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * 화면 오른쪽 아래에 떠 있는 투두 버튼.
 * 투두는 메뉴가 아니라 따로 여는 도구(전체 화면, 홈 화면 바로가기)라서 메뉴 밖에 둔다.
 * 로그 대화 화면(아래 작성 칸)과 프로필 화면(캐릭터 이미지·프로필 카드)은 가리지 않도록 숨긴다.
 */
export function TodoFab() {
  const pathname = usePathname();
  if (/^\/log\/\d+$/.test(pathname) || pathname === "/profile") return null;

  return (
    <Link
      href="/todo"
      aria-label="Todo"
      title="Todo"
      className="site-fab fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex size-11 items-center justify-center rounded-full border border-border bg-background/85 text-ink shadow-lg backdrop-blur-md transition-colors hover:bg-primary hover:text-primary-foreground md:right-4 md:bottom-4 md:size-12"
    >
      <svg viewBox="0 0 12 12" aria-hidden className="size-4" fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M2 6.2 4.8 9 10 3" />
      </svg>
    </Link>
  );
}
