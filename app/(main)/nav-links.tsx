"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode } from "swiper/modules";
import "swiper/css";
import "swiper/css/free-mode";

type Group = "main" | "account";
/** base·spaceId·isDefault: 게시판 메뉴 (같은 종류가 여럿이면 ?s= 로 지금 화면을 가린다) */
/** icon: 메뉴 아이콘 주소 (배포용, 아이콘 메뉴일 때만 보인다. lib/theme-components.ts menuCss) */
type NavItem = { href: string; label: string; base?: string; spaceId?: number; isDefault?: boolean; icon?: string };

// 배포용: main(사이드바 메뉴)은 Settings 의 메뉴 구성을 layout 이 읽어 items 로 넘긴다.
const LINKS: Record<"account", NavItem[]> = {
  // 왼쪽 아래 메뉴(SubMenu) 안의 링크
  account: [
    { href: "/characters", label: "Characters" },
    { href: "/settings", label: "Settings" },
  ],
};

// ---------- 글 화면이 알려 주는 "지금 게시판" (배포용) ----------
// 글 화면(/log/12, /board/3 …) 주소에는 ?s= 가 없어서, 화면이 ActiveSpace 로 글이 속한 게시판을 알려 준다.
let activeSpace: number | null = null;
const listeners = new Set<() => void>();
const setActiveSpace = (id: number | null) => {
  activeSpace = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** 글 화면에 두면 사이드바가 그 글의 게시판을 고른 것으로 보여 준다. 화면을 떠나면 지운다. */
export function ActiveSpace({ id }: { id: number }) {
  useEffect(() => {
    setActiveSpace(id);
    return () => {
      if (activeSpace === id) setActiveSpace(null);
    };
  }, [id]);
  return null;
}

/** 지금 게시판: 주소의 ?s=, 없으면 글 화면이 알려 준 게시판 (useSearchParams 를 쓰므로 Suspense 안에서 부른다) */
export function useNavSpace() {
  const fromUrl = useSearchParams().get("s");
  const fromPage = useSyncExternalStore(subscribe, () => activeSpace, () => null);
  return fromUrl ?? (fromPage !== null ? String(fromPage) : null);
}

/** 이 메뉴 항목이 지금 화면인지 */
export function isActiveItem(l: Pick<NavItem, "href" | "base" | "spaceId" | "isDefault">, pathname: string | null, space: string | null) {
  const base = l.base ?? l.href;
  const onPage = !!pathname && (pathname === base || pathname.startsWith(base + "/"));
  // 게시판 메뉴: ?s= 가 이 게시판이거나, ?s= 가 없고 이 게시판이 그 종류의 기본 게시판일 때
  return onPage && (l.spaceId === undefined || (space ? space === String(l.spaceId) : !!l.isDefault));
}

export function NavLinks({ group, items }: { group: Group; items?: NavItem[] }) {
  const space = useNavSpace();
  return <NavLinksView group={group} items={items} pathname={usePathname()} space={space} />;
}

/**
 * usePathname 은 요청 시점 값이라 Suspense 안에서 읽는다. 그 전엔 활성 표시 없이 그린다.
 * 배포용: main 은 떠 있는 사이드바 안의 알약 모양 항목(데스크톱 세로, 모바일 가로),
 * account 는 왼쪽 아래 메뉴(SubMenu) 안의 줄 항목이다.
 */
export function NavLinksView({
  group,
  items,
  pathname,
  space = null,
}: {
  group: Group;
  items?: NavItem[];
  pathname: string | null;
  /** 지금 게시판: 주소의 ?s=, 없으면 글 화면이 알려 준 게시판 */
  space?: string | null;
}) {
  const minor = group === "account";
  const mobile = useMobile();
  const links = group === "account" ? LINKS.account : (items ?? []);
  const rendered = links.map((l) => {
        const active = isActiveItem(l, pathname, space);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg whitespace-nowrap transition-colors ${l.icon ? "has-icon " : ""}${
              minor ? "px-3 py-2 text-sm" : "site-nav-item block px-3 py-1.5 text-[13px] font-medium md:px-3.5 md:py-2.5 md:text-sm"
            } ${active ? "bg-primary text-primary-foreground" : "text-muted hover:bg-secondary hover:text-ink"}`}
          >
            {l.icon && (
              <span aria-hidden className="site-nav-icon" style={{ "--nav-icon": `url(${l.icon})` } as CSSProperties} />
            )}
            <span className="site-nav-label">{l.label}</span>
          </Link>
        );
      });

  // 모바일 위쪽 메뉴 줄은 swiper 로 밀어서 본다. 끝 항목이 오른쪽 부가 메뉴 버튼·흐려지는 폭(56px)에 가리지 않게 끝을 비운다.
  if (!minor && mobile) {
    return (
      <nav>
        <Swiper modules={[FreeMode]} slidesPerView="auto" spaceBetween={4} freeMode slidesOffsetAfter={56}>
          {links.map((l, i) => (
            <SwiperSlide key={l.href} className="w-auto!">
              {rendered[i]}
            </SwiperSlide>
          ))}
        </Swiper>
      </nav>
    );
  }

  return (
    <nav className={minor ? "flex flex-col" : "site-nav-list flex items-center gap-1 md:flex-col md:items-stretch md:gap-1"}>
      {rendered}
    </nav>
  );
}

const MOBILE = "(max-width: 47.999rem)";

/** 모바일 화면인지. 서버 렌더 때는 모른다고 보고 기본(swiper 없는) 모양으로 그린다. */
function useMobile() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(MOBILE);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(MOBILE).matches,
    () => false,
  );
}
