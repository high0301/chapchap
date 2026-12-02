"use client";

import { useLayoutEffect, useRef } from "react";
import { animate } from "animejs";
import { DICE_MAX_COUNT, DICE_SIDES, type DieSides } from "@/lib/types";

/** 누른 순서대로 쌓인 주사위 → 서버 요청 형식 [{ sides, count }] (처음 나온 순서 유지) */
export function groupDice(dice: DieSides[]) {
  const groups: { sides: DieSides; count: number }[] = [];
  for (const sides of dice) {
    const g = groups.find((x) => x.sides === sides);
    if (g) g.count++;
    else groups.push({ sides, count: 1 });
  }
  return groups;
}

export function diceNotation(dice: DieSides[]) {
  return groupDice(dice)
    .map((g) => `${g.count}d${g.sides}`)
    .join(" + ");
}

type Props = {
  dice: DieSides[];
  onChange: (dice: DieSides[]) => void;
  disabled?: boolean;
};

/**
 * 글쓰기 칸 위의 작은 주사위 영역.
 * 주사위 버튼을 누를 때마다 주사위가 하나씩 추가되고, 실제 결과는 보낼 때 서버가 정한다.
 */
export function DiceTray({ dice, onChange, disabled }: Props) {
  const full = dice.length >= DICE_MAX_COUNT;

  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex items-center gap-1" role="group" aria-label="주사위 추가">
        {DICE_SIDES.map((sides) => (
          <button
            key={sides}
            type="button"
            disabled={disabled || full}
            onClick={() => onChange([...dice, sides])}
            title={`d${sides} 추가`}
            className="h-6 min-w-8 rounded-md bg-wash px-1.5 text-[11px] tabular-nums text-ink-soft transition-colors hover:bg-line-soft hover:text-ink disabled:opacity-40"
          >
            d{sides}
          </button>
        ))}
      </div>

      {dice.length > 0 && (
        // 모바일은 옆 칸이 좁아 주사위가 세로로 쌓이므로 버튼 줄 아래 한 줄을 통째로 쓴다.
        <div className="flex min-w-0 flex-1 items-center gap-2 max-md:basis-full">
          <ul className="flex flex-wrap items-center gap-1" aria-label="굴릴 주사위">
            {dice.map((sides, i) => (
              <PendingDie
                key={i}
                sides={sides}
                onRemove={() => onChange(dice.filter((_, j) => j !== i))}
                disabled={disabled}
              />
            ))}
          </ul>
          <span className="truncate text-[11px] text-muted tabular-nums">{diceNotation(dice)}</span>
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={disabled}
            className="ml-auto shrink-0 text-[11px] text-muted hover:text-ink"
          >
            비우기
          </button>
        </div>
      )}
    </div>
  );
}

/** 보내기 전 대기 중인 주사위. 종류(최댓값)만 보이고, 누르면 빠진다. */
function PendingDie({ sides, onRemove, disabled }: { sides: DieSides; onRemove: () => void; disabled?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);

  // 추가될 때 살짝 튀어 들어온다
  useLayoutEffect(() => {
    if (!ref.current) return;
    const a = animate(ref.current, {
      opacity: [0, 1],
      scale: [0.6, 1],
      rotate: [-90, 0],
      duration: 420,
      ease: "outBack(1.6)",
    });
    return () => {
      a.revert();
    };
  }, []);

  return (
    <li>
      <button
        ref={ref}
        type="button"
        onClick={onRemove}
        disabled={disabled}
        title={`d${sides} · 눌러서 빼기`}
        aria-label={`d${sides} 빼기`}
        className="relative flex size-7 items-center justify-center border border-ink bg-paper text-[11px] font-semibold tabular-nums text-ink hover:border-danger hover:text-danger"
      >
        {/* 결과는 보낼 때 서버가 정하므로, 여기선 주사위 종류(최댓값)만 보여 준다 */}
        <span aria-hidden>{sides}</span>
      </button>
    </li>
  );
}
