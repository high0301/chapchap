import Link from "next/link";
import { formatLogDate } from "@/lib/time";
import type { GalleryLogRef } from "@/lib/types";

/** 문서·아카이브 글에 이은 로그. 누르면 그 로그로 간다. 없으면 아무것도 그리지 않는다. */
export function LinkedLogs({ logs, className = "" }: { logs: GalleryLogRef[]; className?: string }) {
  if (logs.length === 0) return null;
  return (
    <ul className={`flex flex-wrap items-center gap-1.5 text-[12px] ${className}`} aria-label="이어진 로그">
      <li className="mr-0.5 text-[11px] text-muted">로그</li>
      {logs.map((l) => (
        <li key={l.id} className="min-w-0 max-w-full">
          <Link
            href={`/log/${l.id}`}
            // 배포용: 로그 고르기 칸의 칩과 같은 모양 (날짜는 작은 딱지)
            className="flex max-w-full items-center gap-2 rounded-lg bg-wash py-1 pr-2.5 pl-1 transition-colors hover:bg-line-soft"
          >
            <span className="shrink-0 rounded-md bg-paper px-1.5 py-0.5 text-[10.5px] text-muted tabular-nums">{formatLogDate(l.logDate)}</span>
            <span className="truncate">{l.title ?? "무제"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
