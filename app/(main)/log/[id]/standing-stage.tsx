"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { animate } from "animejs";
import { characterImageUrl, PORTRAIT_WIDTHS, type Post, type StandingSide } from "@/lib/types";

/** 스탠딩 한쪽이 차지할 수 있는 최대 너비 (로그 영역 너비 대비) */
const MAX_WIDTH_RATIO = 0.5;

type Side = StandingSide;

/**
 * 로그 화면 양옆의 스탠딩 이미지. 로그 Edit 에서 캐릭터마다 고른 쪽에 선다.
 * 쪽을 정하지 않은 캐릭터는 보는 사람 기준으로 상대 캐릭터는 왼쪽, 내 캐릭터는 오른쪽.
 * 지금 보고 있는 위치까지의 글 중 가장 최근에 고른 스탠딩을 보여 준다.
 * 로그 영역 높이에 맞춰 크게 깔리는 배경이다. 글 칸이 반투명 블러 막을 깔고 있어 글을 읽는 데 방해되지 않는다.
 */
export function StandingStage({
  posts,
  meId,
  characters,
  scrollRef,
}: {
  posts: Post[];
  meId: number;
  characters: { id: number; side: Side | null }[];
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const [box, setBox] = useState({ width: 0, height: 0, scrollbar: 0 });
  const [lastVisibleId, setLastVisibleId] = useState<number>(Infinity);

  // 여백 크기 (창 크기가 바뀔 때마다)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () =>
      setBox({ width: el.clientWidth, height: el.clientHeight, scrollbar: el.offsetWidth - el.clientWidth });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollRef]);

  // 화면 아래쪽 끝에 걸린 마지막 글 (스크롤할 때마다, rAF 로 묶어서)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const bottom = el.scrollTop + el.clientHeight;
      const nodes = el.querySelectorAll<HTMLElement>("[data-post-id]");
      let id = -1;
      // 글은 아래로 갈수록 id 가 커지므로 이진 탐색
      let lo = 0;
      let hi = nodes.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (nodes[mid].offsetTop < bottom) {
          id = Number(nodes[mid].dataset.postId);
          lo = mid + 1;
        } else hi = mid - 1;
      }
      setLastVisibleId(id);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [scrollRef, posts]);

  const pick = (side: Side) => {
    for (let i = posts.length - 1; i >= 0; i--) {
      const p = posts[i];
      if (p.id > lastVisibleId || !p.standingImageId) continue;
      const chosen = characters.find((c) => c.id === p.character?.id)?.side;
      if ((chosen ?? (p.authorId === meId ? "right" : "left")) === side) return p;
    }
    return null;
  };

  if (box.width === 0) return null;
  const maxWidth = Math.floor(box.width * MAX_WIDTH_RATIO);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {(["left", "right"] as const).map((side) => {
        const post = pick(side);
        return post ? (
          <Standing
            key={`${side}:${post.standingImageId}`}
            side={side}
            imageId={post.standingImageId!}
            maxWidth={maxWidth}
            height={box.height}
            offset={side === "right" ? box.scrollbar : 0}
          />
        ) : null;
      })}
    </div>
  );
}

function Standing({
  side,
  imageId,
  maxWidth,
  height,
  offset,
}: {
  side: Side;
  imageId: number;
  maxWidth: number;
  height: number;
  offset: number;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  // 전신은 보통 세로로 길어서 너비가 높이의 절반을 넘지 않는다고 보고 받을 크기를 고른다.
  const need = Math.min(maxWidth, height * 0.5) * dpr;
  const w = PORTRAIT_WIDTHS.find((x) => x >= need) ?? PORTRAIT_WIDTHS[PORTRAIT_WIDTHS.length - 1];

  // 바뀔 때 옆에서 살짝 밀려 들어온다
  useLayoutEffect(() => {
    if (!ref.current) return;
    const a = animate(ref.current, {
      opacity: [0, 1],
      translateX: [side === "left" ? -16 : 16, 0],
      duration: 600,
      ease: "outCubic",
    });
    return () => {
      a.revert();
    };
  }, [side]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={`${characterImageUrl(imageId)}?w=${w}`}
      alt=""
      decoding="async"
      className="absolute bottom-0 h-[96%] w-auto object-contain object-bottom"
      style={{ maxWidth, [side]: offset }}
    />
  );
}
