"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * 배포용: 사이드바 아래쪽에 있던 부가 메뉴(캐릭터, 설정, 알림, 효과음, 로그아웃)를
 * 왼쪽 아래 떠 있는 버튼으로 모으고, 누르면 그 위로 떠 있는 메뉴(shadcn/ui Popover)를 연다.
 *
 * 모바일에서는 화면마다 자리가 바뀌지 않도록 항상 위쪽 떠 있는 메뉴 줄의 오른쪽 끝에 둔다.
 */
export function SubMenu({ children }: { children: React.ReactNode }) {
  return (
    // usePathname 은 요청 시점 값이라 Suspense 안에서 읽는다. 그 전엔 기본 자리(왼쪽 아래)에 그린다.
    <Suspense fallback={<SubMenuView pathname={null}>{children}</SubMenuView>}>
      <SubMenuWithPath>{children}</SubMenuWithPath>
    </Suspense>
  );
}

function SubMenuWithPath({ children }: { children: React.ReactNode }) {
  return <SubMenuView pathname={usePathname()}>{children}</SubMenuView>;
}

/** 데스크톱(md 이상)인지. 메뉴를 버튼 위로 열지(데스크톱, 왼쪽 아래) 아래로 열지(모바일, 오른쪽 위) 고르는 데 쓴다. */
const DESKTOP = "(min-width: 48rem)";
function useDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

function SubMenuView({ pathname, children }: { pathname: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const desktop = useDesktop();

  // 다른 화면으로 넘어가면 닫는다
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else setOpen(false);
  }, [pathname]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="메뉴"
          title="메뉴"
          className={cn(
            "site-submenu fixed z-40 flex items-center justify-center rounded-full border border-border bg-background/85 text-foreground shadow-lg backdrop-blur-md transition-colors hover:bg-secondary data-[state=open]:bg-primary data-[state=open]:text-primary-foreground",
            // 데스크톱: 떠 있는 사이드바 아래, 왼쪽 아래 구석
            "md:bottom-4 md:left-4 md:size-12",
            // 모바일: 항상 위쪽 메뉴 줄 오른쪽 끝
            "max-md:top-[calc(env(safe-area-inset-top)+1.375rem)] max-md:right-5 max-md:size-9",
          )}
        >
          <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            {open ? <path d="M4 4l8 8M12 4l-8 8" /> : <path d="M3 4.5h10M3 8h10M3 11.5h10" />}
          </svg>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side={desktop ? "top" : "bottom"}
        align={desktop ? "start" : "end"}
        sideOffset={10}
        className="w-56 rounded-xl p-2"
        // 메뉴 안에서 띄운 대화상자(알림 차단 안내)를 누를 때 메뉴가 닫히지 않게
        onInteractOutside={(e) => {
          if ((e.target as HTMLElement | null)?.closest("[data-slot=dialog-content]")) e.preventDefault();
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
