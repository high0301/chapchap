"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { animate, stagger } from "animejs";
import { Clock3, MessageSquareText } from "lucide-react";
import { playPageFlip } from "@/lib/sfx";
import { formatShort } from "@/lib/time";
import type { LogCard } from "@/lib/types";
import { ScriptMark } from "./script-mark";
import { LockMark } from "@/app/components/secret";

export function LogGrid({ logs }: { logs: LogCard[] }) {
  const ref = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const cards = ref.current?.querySelectorAll("[data-card]");
    if (!cards?.length) return;
    // 카드가 살짝 아래에서 차례로 떠오른다.
    const anim = animate(cards, {
      opacity: [0, 1],
      translateY: [18, 0],
      delay: stagger(55, { start: 40 }),
      duration: 800,
      ease: "outExpo",
    });
    return () => {
      anim.revert();
    };
  }, []);

  return (
    <ul ref={ref} className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-6 md:gap-8">
      {logs.map((log) => (
        <li key={log.id} data-card style={{ opacity: 0 }}>
          {/* 배포용 카드: 선 없이 옅은 그림자, 위쪽은 달력처럼 날짜를 크게, 아래는 제목과 글 수·마지막 글 시각 */}
          <Link
            href={`/log/${log.id}`}
            onClick={() => void playPageFlip()}
            className="box-soft box-soft-hover group flex aspect-[4/5] flex-col overflow-hidden rounded-xl bg-paper"
          >
            <LogDate iso={log.logDate} category={log.category?.name ?? null} />
            <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-3.5">
              <p className={`line-clamp-3 text-[15px] leading-snug font-semibold ${log.locked ? "text-muted" : ""}`}>
                {log.secret && <LockMark className="mr-1.5 text-muted" />}
                {log.title ?? <span className="font-normal text-muted">무제</span>}
              </p>
              {/* relative: 스크립트 말풍선(placement="card")이 이 줄 폭에 맞춰 뜬다 */}
              <div className="relative mt-auto flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
                <span className="flex items-center gap-2">
                  <span className="flex items-center gap-1">
                    <MessageSquareText aria-hidden className="size-3.5" />
                    {log.postCount}
                  </span>
                  {log.script && <ScriptMark script={log.script} placement="card" className="text-ink-soft" />}
                </span>
                {log.lastPostAt && (
                  <span className="flex items-center gap-1" title="마지막 글">
                    <Clock3 aria-hidden className="size-3.5" />
                    {formatShort(log.lastPostAt)}
                  </span>
                )}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 카드 머리: 일(日)을 크게, 연·월은 작게. 오른쪽 위에 카테고리. */
function LogDate({ iso, category }: { iso: string; category: string | null }) {
  const [y, m, d] = iso.split("-");
  return (
    <div className="relative flex items-end gap-2.5 bg-wash px-4 pt-4 pb-3 transition-colors group-hover:bg-line-soft/70">
      <span className="text-[34px] leading-none font-light tracking-tight tabular-nums">{Number(d)}</span>
      <span className="flex flex-col pb-0.5 text-[10px] leading-tight text-muted tabular-nums">
        <span>{y}</span>
        <span>{Number(m)}월</span>
      </span>
      {category && (
        <span className="absolute top-3 right-3 max-w-[55%] truncate rounded-full bg-paper/80 px-2 py-0.5 text-[10px] text-ink-soft">
          {category}
        </span>
      )}
    </div>
  );
}
