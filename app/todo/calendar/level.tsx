"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { animate } from "animejs";
import { levelOf, type ChallengeSuccess } from "@/lib/challenge-shared";
import { playFanfare } from "@/lib/sfx";
import { PixelSprite } from "./stamp";

// 레벨·보상 화면의 도트 그림: GrafxKid "Mini FX, Items & UI" (CC0 1.0) — public/calendar

/** 하트 한 칸. 비어 있으면 흐린 회색 하트 */
function Heart({ full, scale }: { full: boolean; scale: number }) {
  const c = 8 * scale;
  const style: CSSProperties = {
    display: "inline-block",
    width: c,
    height: c,
    backgroundImage: "url(/calendar/hearts.png)",
    backgroundSize: `${2 * c}px ${c}px`,
    backgroundPosition: "0 0",
    imageRendering: "pixelated",
    filter: full ? undefined : "grayscale(1) opacity(0.3)",
    transition: "filter 400ms",
  };
  return <span aria-hidden style={style} />;
}

const HEARTS = 10;

/** 레벨 카드: 내 이름과 큰 레벨 숫자 + 하트 10칸 경험치 막대 */
export function LevelCard({ name, xp, successCount }: { name: string; xp: number; successCount: number }) {
  const { level, into, need } = levelOf(xp);
  const filled = Math.floor((into / need) * HEARTS);
  return (
    <section className="box-soft bg-paper px-4 py-4 md:px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 leading-none">
          <span className="label-caps block text-[10px] text-muted">Level</span>
          <span className="mt-1 flex min-w-0 items-baseline gap-2">
            <span className="truncate text-[20px] font-semibold">{name}</span>
            <span className="shrink-0 text-[28px] font-bold tabular-nums">Lv.{level}</span>
          </span>
        </div>
        <span className="text-right text-[11px] leading-relaxed text-muted">
          달성한 챌린지
          <br />
          <b className="text-[15px] font-semibold text-ink tabular-nums">{successCount}</b>개
        </span>
      </div>
      <div
        className="mt-4 flex flex-wrap gap-1"
        role="meter"
        aria-label="다음 레벨까지"
        aria-valuemin={0}
        aria-valuemax={need}
        aria-valuenow={into}
      >
        {Array.from({ length: HEARTS }, (_, i) => (
          <Heart key={i} full={i < filled} scale={3} />
        ))}
      </div>
      <p className="mt-2 flex justify-between gap-2 text-[12px] tabular-nums">
        <span className="font-medium text-ink-soft">
          {into} / {need} XP
        </span>
        <span className="text-muted">다음 레벨까지 {need - into} XP</span>
      </p>
    </section>
  );
}

/**
 * 열린 상자에서 동전이 분수처럼 튀어 올랐다 떨어진다.
 * 팝업은 맨 위 층(top layer)에 뜨므로 lib/particles 의 화면 층 대신 상자 안에 직접 띄운다.
 */
function coinFountain(host: HTMLElement) {
  const size = 24;
  for (let i = 0; i < 12; i++) {
    const coin = document.createElement("span");
    Object.assign(coin.style, {
      position: "absolute",
      left: `calc(50% - ${size / 2}px)`,
      top: "20%",
      width: `${size}px`,
      height: `${size}px`,
      backgroundImage: "url(/particles/" + (i % 4 === 3 ? "sparkle-yellow" : "coin") + ".png)",
      backgroundSize: `${(i % 4 === 3 ? 5 : 4) * size}px ${size}px`,
      imageRendering: "pixelated",
      pointerEvents: "none",
    });
    host.appendChild(coin);
    const frames = i % 4 === 3 ? 5 : 4;
    const spin = coin.animate([{ backgroundPositionX: "0px" }, { backgroundPositionX: `${-frames * size}px` }], {
      duration: 90 * frames,
      iterations: Infinity,
      easing: `steps(${frames})`,
    });
    const vx = (Math.random() - 0.5) * 260;
    const peak = 90 + Math.random() * 70;
    const keyframes: Keyframe[] = [];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const h = 4 * peak * t * (1 - t) - 60 * t * t;
      keyframes.push({ transform: `translate(${vx * t}px, ${-h}px)`, opacity: t > 0.8 ? (1 - t) * 5 : 1, offset: t });
    }
    coin
      .animate(keyframes, { duration: 900 + Math.random() * 300, delay: i * 30, easing: "linear", fill: "both" })
      .finished.then(
        () => (spin.cancel(), coin.remove()),
        () => coin.remove(),
      );
  }
}

/**
 * 챌린지 달성 팝업. 보물 상자가 덜컹이다 열리면서 동전이 튀어나오고, 축하 문구와 내가 약속한 선물이 나온다.
 */
export function CelebrationDialog({ success, onClose }: { success: ChallengeSuccess | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const chest = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState(0);
  const [shown, setShown] = useState<ChallengeSuccess | null>(null);

  // 닫는 동안에도 내용이 남아 있도록 마지막 값을 들고 있는다
  if (success && success !== shown) {
    setShown(success);
    setFrame(0);
  }

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!success) {
      if (dialog.open) dialog.close();
      return;
    }
    if (!dialog.open) dialog.showModal();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const anims = [animate(dialog, { opacity: [0, 1], scale: [0.86, 1], duration: 420, ease: "outBack(1.6)" })];
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (reduce) {
      setFrame(2);
    } else if (chest.current) {
      // 덜컹덜컹 → 열림
      anims.push(
        animate(chest.current, {
          rotate: [0, -8, 8, -6, 6, 0],
          translateY: [0, -4, 0, -3, 0, 0],
          duration: 700,
          delay: 250,
          ease: "inOutSine",
        }),
      );
      timers.push(setTimeout(() => setFrame(1), 950));
      timers.push(
        setTimeout(() => {
          setFrame(2);
          if (chest.current) coinFountain(chest.current);
          if (chest.current) animate(chest.current, { scale: [1, 1.15, 0.95, 1], duration: 520, ease: "outElastic(1, .6)" });
        }, 1080),
      );
    }
    playFanfare();
    return () => {
      anims.forEach((a) => a.revert());
      timers.forEach(clearTimeout);
    };
  }, [success]);

  const s = shown;
  const leveledUp = s && s.levelAfter > s.levelBefore;

  return (
    <dialog
      ref={ref}
      aria-labelledby="celebrate-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto w-[min(380px,calc(100vw-32px))] overflow-visible rounded-xl bg-paper p-0 text-center shadow-2xl text-ink backdrop:bg-ink/30"
    >
      {s && (
        <div className="px-6 pt-8 pb-6">
          <div ref={chest} className="relative mx-auto w-fit">
            <PixelSprite src="/calendar/chest.png" frames={3} frame={frame} cell={32} cellHeight={16} scale={4} />
          </div>
          <h2 id="celebrate-title" className="mt-5 text-[17px] leading-snug font-semibold">
            축하합니다!
            <br />
            챌린지 달성에 성공했어요!
          </h2>
          <p className="mt-2 text-[13px] text-muted">「{s.title}」</p>

          <div className="cal-tint mt-5 rounded-lg px-4 py-4">
            <p className="flex items-center justify-center gap-1.5 text-[12px] font-semibold cal-accent-text">
              <PixelSprite src="/particles/presents.png" frames={3} frame={1} scale={1} />
              나를 위한 선물!
            </p>
            <p className="mt-2 text-[15px] leading-relaxed font-medium break-keep">
              {s.reward ?? "스스로를 듬뿍 칭찬해 주세요. 정말 잘했어요!"}
            </p>
          </div>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-[12px] text-ink-soft tabular-nums">
            <PixelSprite src="/particles/coin.png" frames={4} scale={1} />+{s.xp} XP
            {leveledUp && (
              <span className="ml-1 font-semibold text-ink">
                · 레벨 업! Lv.{s.levelBefore} → Lv.{s.levelAfter}
              </span>
            )}
          </p>

          <button type="button" onClick={onClose} className="btn btn-solid mt-6 h-10 w-full text-sm" autoFocus>
            고마워, 나!
          </button>
        </div>
      )}
    </dialog>
  );
}
