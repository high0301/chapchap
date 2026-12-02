"use client";

import { useLayoutEffect, useRef } from "react";
import { animate, utils } from "animejs";

/** 홈 내용 묶음. 들어올 때 살짝 떠오른다. (배포용: 모양은 page.tsx 가 정하고 여기선 움직임만) */
export function HomeCard({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!ref.current) return;
    const a = animate(ref.current, {
      opacity: [0, 1],
      translateY: [18, 0],
      duration: 900,
      ease: "outCubic",
    });
    return () => {
      a.revert();
    };
  }, []);

  return (
    <div ref={ref}>{children}</div>
  );
}

/** 0 에서 value 까지 올라가는 숫자. 서버 렌더 결과는 처음부터 최종값이다. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const counter = { n: 0 };
    const a = animate(counter, {
      n: value,
      duration: 1400,
      delay: 250,
      ease: "outExpo",
      modifier: utils.round(0),
      onUpdate: () => {
        el.textContent = String(counter.n);
      },
      onComplete: () => {
        el.textContent = String(value);
      },
    });
    el.textContent = "0";
    return () => {
      a.revert();
      el.textContent = String(value);
    };
  }, [value]);

  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}
