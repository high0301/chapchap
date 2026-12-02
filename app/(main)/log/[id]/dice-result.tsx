import type { DiceResult } from "@/lib/types";

/**
 * 글에 함께 남는 주사위 결과. 종류별로 묶어서 눈 하나하나와 합을 보여 준다.
 * 최댓값(크리티컬)은 칠한 칸, 1(펌블)은 점선 칸으로 구분한다.
 */
export function DiceResultView({ dice, center }: { dice: DiceResult; center?: boolean }) {
  const multi = dice.groups.length > 1;
  return (
    <div
      className={`mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 ${center ? "justify-center" : ""}`}
      aria-label={`주사위 ${dice.notation} 결과 ${dice.total}`}
    >
      {dice.groups.map((g, i) => {
        const sum = g.rolls.reduce((a, b) => a + b, 0);
        return (
          <div key={i} className="flex items-center gap-1.5">
            <span className="label-caps mr-0.5 text-[10px] text-muted">
              {g.rolls.length}d{g.sides}
            </span>
            {g.rolls.map((v, j) => {
              const crit = v === g.sides;
              const fumble = v === 1;
              return (
                <span
                  key={j}
                  data-die
                  title={crit ? "최댓값" : fumble ? "1" : undefined}
                  className={`flex size-7 items-center justify-center rounded-md text-[12px] font-semibold tabular-nums ${
                    crit
                      ? "border border-ink bg-ink text-paper"
                      : fumble
                        ? "border border-dashed border-muted text-muted"
                        : "border border-ink text-ink"
                  }`}
                >
                  {v}
                </span>
              );
            })}
            {g.rolls.length > 1 && <span className="ml-0.5 text-[12px] text-muted tabular-nums">= {sum}</span>}
          </div>
        );
      })}
      {multi && (
        <span className="rounded-full bg-paper px-2.5 py-0.5 text-[12px] font-semibold tabular-nums">합계 {dice.total}</span>
      )}
    </div>
  );
}
