"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { animate } from "animejs";
import { characterImageUrl, PORTRAIT_WIDTHS, STANDING_EDGE_FADE, type Post, type StandingSide } from "@/lib/types";

/** 스탠딩 한쪽이 차지할 수 있는 최대 너비 (로그 영역 너비 대비) */
const MAX_WIDTH_RATIO = 0.5;
/** 이 너비보다 좁으면(모바일) 가로로 넓은 스탠딩을 줄이지 않고 좌우를 흐리게 잘라 보인다 */
const MOBILE_MAX = 768;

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
  front,
}: {
  posts: Post[];
  meId: number;
  characters: { id: number; side: Side | null }[];
  scrollRef: RefObject<HTMLDivElement | null>;
  /** 배포용: 배경 대신 글 앞에 절반 크기로 띄운다 (모바일 스탠딩 보기) */
  front?: boolean;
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
  const scale = front ? 0.5 : 1;
  const maxWidth = Math.floor(box.width * MAX_WIDTH_RATIO * scale);

  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${front ? "z-10" : ""}`}>
      {(["left", "right"] as const).map((side) => {
        const post = pick(side);
        return post ? (
          <Standing
            key={`${side}:${post.standingImageId}`}
            side={side}
            imageId={post.standingImageId!}
            cropX={post.standingCropX ?? 50}
            maxWidth={maxWidth}
            height={box.height * scale}
            offset={side === "right" ? box.scrollbar : 0}
            cropWide={box.width < MOBILE_MAX}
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
  cropWide,
  cropX,
}: {
  side: Side;
  imageId: number;
  /** 잘릴 때 가운데로 둘 가로 위치 (이미지 너비의 %) */
  cropX: number;
  maxWidth: number;
  height: number;
  offset: number;
  cropWide: boolean;
}) {
  const ref = useRef<HTMLImageElement>(null);
  // 높이에 맞췄을 때 maxWidth 를 넘는 가로로 넓은 이미지인지 (불러온 뒤에 안다)
  const [ratio, setRatio] = useState(0);
  const crop = cropWide && ratio * height * 0.96 > maxWidth;
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  // 전신은 보통 세로로 길어서 너비가 높이의 절반을 넘지 않는다고 보고 받을 크기를 고른다.
  // 잘라 보일 넓은 이미지는 높이를 지키므로 그만큼 큰 것을 받는다.
  const need = (crop ? ratio * height * 0.96 : Math.min(maxWidth, height * 0.5)) * dpr;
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
      onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
      // 넓은 이미지는 높이를 지킨 채 가운데만 maxWidth 만큼 보이고, 잘린 좌우 끝은 흐리게
      className={`absolute bottom-0 object-bottom ${crop ? "object-cover" : "w-auto object-contain"}`}
      style={{
        maxWidth,
        width: crop ? maxWidth : undefined,
        height: height * 0.96,
        [side]: offset,
        ...(crop && {
          objectPosition: `${cropX}% bottom`,
          maskImage: STANDING_EDGE_FADE,
          WebkitMaskImage: STANDING_EDGE_FADE,
        }),
      }}
    />
  );
}
