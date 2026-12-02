"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { VersionNotice } from "@/lib/version-notice";

/** 닫은 버전을 기억해 두는 키. 더 새 버전이 나오면 다시 뜬다. */
const DISMISS_KEY = "rp_version_notice_dismissed";

/**
 * 배포용: 관리자에게 왼쪽 아래(부가 메뉴 버튼 위)에 띄우는 새 버전 알림.
 * 누르면 Settings 의 Version 칸으로 가고, X 로 닫으면 그 버전은 다시 띄우지 않는다. Settings 화면에서는 숨긴다.
 */
export function VersionPopup({ notice }: { notice: VersionNotice }) {
  const pathname = usePathname();
  // 서버 렌더 때는 localStorage 를 모르므로 처음에는 숨겨 두고, 읽은 뒤 띄운다.
  const [dismissed, setDismissed] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY));
    } catch {
      setDismissed(null);
    }
  }, []);

  if (dismissed === undefined || dismissed === notice.latest || pathname === "/settings") return null;

  const close = () => {
    setDismissed(notice.latest);
    try {
      localStorage.setItem(DISMISS_KEY, notice.latest);
    } catch {}
  };

  return (
    <div
      role="status"
      className={
        "fixed z-40 w-72 max-w-[calc(100vw-1.5rem)] animate-in fade-in slide-in-from-bottom-2 duration-500 " +
        // 부가 메뉴 버튼(모바일 왼쪽 아래 2.75rem, 데스크톱 3rem) 바로 위
        "bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.5rem)] left-3 md:bottom-20 md:left-4"
      }
    >
      <Link
        href="/settings#version"
        className="block rounded-xl border border-border bg-background/95 py-3.5 pr-10 pl-4 shadow-lg backdrop-blur-md transition-colors hover:bg-secondary"
      >
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-primary" />새 버전 v{notice.latest} 이 나왔습니다
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          지금은 v{notice.current} 입니다. 눌러서 업데이트 방법을 확인하세요.
        </p>
      </Link>
      <button
        type="button"
        onClick={close}
        aria-label="알림 닫기"
        title="닫기"
        className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-secondary hover:text-ink"
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}
