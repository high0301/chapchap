"use client";

import { usePathname } from "next/navigation";
import { pageBgKey } from "@/lib/home-design";
import { isActiveItem, useNavSpace } from "./nav-links";

/** 게시판 페이지를 가리는 데 쓰는 값 (layout 이 Settings 의 메뉴 구성에서 만든다) */
export type BgSpace = { href: string; base: string; spaceId: number; isDefault: boolean };

/**
 * 지금 페이지의 키 (lib/home-design.ts pageBgKey): 홈, 게시판마다, 그 밖의 페이지.
 * 게시판은 사이드바 메뉴와 같은 규칙으로 가린다. useSearchParams 를 쓰므로 Suspense 안에서 부른다.
 */
export function usePageKey(spaces: BgSpace[]) {
  const pathname = usePathname();
  const space = useNavSpace();
  if (pathname === "/home" || pathname.startsWith("/home/")) return pageBgKey.home;
  const s = spaces.find((x) => isActiveItem(x, pathname, space));
  return s ? pageBgKey.space(s.spaceId) : pageBgKey.other;
}

/**
 * 페이지 배경 (배포용, Settings → Home 의 배경 이미지·적용 범위).
 * 어느 페이지에 어떤 이미지를 깔지는 layout 이 정해 urls 로 넘기고(키: lib/home-design.ts pageBgKey),
 * 여기서는 주소로 지금 페이지를 가려 그 이미지를 깐다. 흐리게 깔고 바탕색을 덮어 글이 읽히게 한다.
 */
export function PageBackground({
  urls,
  spaces,
  blur,
  dim,
}: {
  urls: Record<string, string | null>;
  spaces: BgSpace[];
  blur: number;
  dim: number;
}) {
  const url = urls[usePageKey(spaces)];
  if (!url) return null;
  return (
    // 가장자리가 비지 않게 살짝 키운다. 본문(site-body)보다 앞에 두어 그 뒤에 깔린다.
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 scale-110 bg-cover bg-center" style={{ backgroundImage: `url(${url})`, filter: `blur(${blur}px)` }} />
      <div className="absolute inset-0 bg-paper" style={{ opacity: dim / 100 }} />
    </div>
  );
}
