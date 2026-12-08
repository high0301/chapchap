"use client";

import type { CSSProperties } from "react";
import type { StampView } from "@/lib/challenge-shared";
import { playStamp } from "@/lib/sfx";

/** 도트 스프라이트 시트에서 칸 하나를 정수배로 키워 그린다 */
export function PixelSprite({
  src,
  frames,
  frame = 0,
  cell = 16,
  cellHeight = cell,
  scale = 2,
  className,
  style,
}: {
  src: string;
  frames: number;
  frame?: number;
  cell?: number;
  cellHeight?: number;
  scale?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const w = cell * scale;
  const h = cellHeight * scale;
  return (
    <span
      aria-hidden
      className={className}
      style={{
        display: "inline-block",
        width: w,
        height: h,
        backgroundImage: `url(${src})`,
        backgroundSize: `${frames * w}px ${h}px`,
        backgroundPosition: `${-frame * w}px 0`,
        backgroundRepeat: "no-repeat",
        imageRendering: "pixelated",
        flexShrink: 0,
        ...style,
      }}
    />
  );
}

/**
 * 도장 그림 하나를 정사각형에 그린다. 크기는 size(px) 또는 className(size-8 등)으로 정한다.
 * 도트 시트는 칸을 골라 꽉 채우고, 직접 올린 그림은 비율을 지켜 담는다(작은 도트 그림이면 뭉개지지 않게).
 * 도장 틀은 그리지 않는다. 그림 자체가 도장 자국이다.
 * 기울이지 않는다. 도트 그림을 비스듬히 돌리면 픽셀 가장자리가 들쭉날쭉 깨져 보인다.
 */
export function StampArt({
  view,
  size,
  mark,
  className,
  style: extra,
}: {
  view: StampView;
  size?: number;
  /** slamStamp 으로 찾을 때 쓰는 data-mark 값 */
  mark?: string;
  className?: string;
  /** 위치·크기를 비율로 정할 때 */
  style?: CSSProperties;
}) {
  const style: CSSProperties = {
    display: "inline-block",
    width: size,
    height: size,
    ...extra,
    flexShrink: 0,
    backgroundRepeat: "no-repeat",
    imageRendering: view.kind === "dot" || view.pixel ? "pixelated" : undefined,
  };
  if (view.kind === "dot") {
    // 비율로 칸을 고르므로 어떤 크기로 그려도 맞는다
    style.backgroundImage = `url(${view.src})`;
    style.backgroundSize = `${view.frames * 100}% 100%`;
    style.backgroundPosition = `${view.frames > 1 ? (view.frame / (view.frames - 1)) * 100 : 0}% 0`;
  } else {
    style.backgroundImage = `url(${view.src})`;
    style.backgroundSize = "contain";
    style.backgroundPosition = "center";
  }
  return <span aria-hidden data-mark={mark} className={className} style={style} />;
}

/** 도트 도장을 원본 크기로 찍을 때의 배율. 사이트의 다른 도트 그림(lib/particles.ts)과 같은 2배 */
const DOT_SCALE = 2;

/**
 * 도장 그림을 늘리지 않고 원본 크기로 그린다. className·style 은 그림이 놓일 상자이고, 그림은 그 안 가운데에 선다.
 * 직접 올린 그림은 원래 픽셀 크기 그대로(상자보다 크면 상자에 맞춰 줄인다), 도트 그림은 뭉개지지 않는 2배 크기다.
 * data-mark 는 그림 자체에 붙여, '꿍' 모션이 그림 크기대로 움직이게 한다.
 */
export function NaturalStamp({
  view,
  mark,
  className,
  style,
}: {
  view: StampView;
  mark?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span aria-hidden className={`flex items-center justify-center ${className ?? ""}`} style={style}>
      {view.kind === "dot" ? (
        <span
          data-mark={mark}
          style={{ display: "inline-block", width: 16 * DOT_SCALE, height: 16 * DOT_SCALE }}
        >
          <PixelSprite src={view.src} frames={view.frames} frame={view.frame} scale={DOT_SCALE} />
        </span>
      ) : (
        // 원본 크기를 알아야 하므로 배경 대신 img 로 그린다
        // eslint-disable-next-line @next/next/no-img-element
        <img
          data-mark={mark}
          src={view.src}
          alt=""
          draggable={false}
          className="max-h-full max-w-full"
          style={{ imageRendering: view.pixel ? "pixelated" : undefined }}
        />
      )}
    </span>
  );
}

// ---------- '꿍' 모션 ----------

/** 그림이 종이에 닿는 순간 (전체 길이에 대한 비율) */
const IMPACT = 0.34;

/**
 * mark(도장 그림 요소)가 위에서 크게 떠 있다가 '꿍' 내려찍힌다.
 * 닿는 순간 납작하게 눌렸다가 쫀득하게 튕기며 자리 잡고, 칸이 살짝 흔들린다.
 * 소리는 닿는 순간에 맞춰 낸다. 움직임 줄이기를 켠 기기에서는 그림만 부드럽게 나타난다.
 */
export function slamStamp(mark: Element | null, { big = false, sound = true, delay = 0 } = {}) {
  if (!mark || typeof window === "undefined" || !("animate" in Element.prototype)) return;
  const el = mark as HTMLElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduce) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay, fill: "backwards" });
    if (sound) setTimeout(() => playStamp({ big }), delay);
    return;
  }

  const duration = big ? 780 : 660;
  const hit = delay + duration * IMPACT;
  if (sound) setTimeout(() => playStamp({ big }), Math.max(0, hit - 25));

  // 높이 크게 떠 있다 → 빨라지며 내려옴 → 납작 → 길쭉 → 살짝 납작 → 제자리
  el.animate(
    [
      { opacity: 0, transform: `translateY(-18%) scale(2.4)`, easing: "cubic-bezier(.5,0,.9,.45)" },
      { opacity: 1, transform: `translateY(-10%) scale(1.9)`, offset: 0.12, easing: "cubic-bezier(.6,0,1,.5)" },
      { opacity: 1, transform: `translateY(4%) scale(1.25, 0.72)`, offset: IMPACT },
      { opacity: 1, transform: `translateY(-3%) scale(0.88, 1.14)`, offset: IMPACT + 0.16 },
      { opacity: 1, transform: `translateY(1%) scale(1.07, 0.95)`, offset: IMPACT + 0.32 },
      { opacity: 1, transform: `scale(0.98, 1.02)`, offset: IMPACT + 0.48 },
      { opacity: 1, transform: `scale(1)` },
    ],
    { duration, delay, fill: "backwards" },
  );

  // 찍힌 자리가 '쿵' 하고 살짝 흔들린다
  el.closest<HTMLElement>("[data-stamp-shake]")?.animate(
    [
      { transform: "translate(0,0)" },
      { transform: "translate(0,3px)" },
      { transform: "translate(-1px,-1px)" },
      { transform: "translate(1px,1px)" },
      { transform: "translate(0,0)" },
    ],
    { duration: 240, delay: hit },
  );
}
