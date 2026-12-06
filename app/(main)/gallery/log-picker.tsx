"use client";

import { useState } from "react";
import { formatLogDate } from "@/lib/time";
import type { GalleryLogRef } from "@/lib/types";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** 접혀 있을 때 보이는 최근 로그 수 */
const PREVIEW = 3;
/** 펼쳤을 때 한 쪽에 보이는 로그 수 */
const PAGE = 10;

/**
 * 이어질 로그를 고르는 칸. 로그가 많아져도 길어지지 않게:
 *  - 고른 로그는 맨 위에 따로 모아 둔다 (목록 어디에 있든 바로 뺄 수 있게)
 *  - 목록은 최근 로그 3개만 보이고, 더보기로 펼치면 쪽(10개씩)으로 넘겨 본다
 *  - 제목·날짜로 찾으면 찾은 로그만 같은 방식으로 보인다
 */
export function LogPicker({
  logs,
  selected,
  onChange,
}: {
  logs: GalleryLogRef[];
  selected: number[];
  onChange: (ids: number[]) => void;
}) {
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);

  if (logs.length === 0) return <p className="mt-2 text-xs text-muted">아직 로그가 없습니다.</p>;

  const query = q.trim().toLowerCase();
  const matched = query
    ? logs.filter((l) => (l.title ?? "무제").toLowerCase().includes(query) || l.logDate.includes(query) || formatLogDate(l.logDate).includes(query))
    : logs;
  const pages = Math.max(1, Math.ceil(matched.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = expanded ? matched.slice(current * PAGE, (current + 1) * PAGE) : matched.slice(0, PREVIEW);
  const picked = selected.map((id) => logs.find((l) => l.id === id)).filter((l): l is GalleryLogRef => !!l);

  const toggle = (id: number) => onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

  return (
    <div className="mt-2">
      {picked.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="고른 로그">
          {picked.map((l) => (
            <li key={l.id}>
              <LogChip log={l} on onClick={() => toggle(l.id)} label={`${l.title ?? "무제"} 빼기`} remove />
            </li>
          ))}
        </ul>
      )}
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(0);
        }}
        placeholder="제목·날짜로 로그 찾기"
        aria-label="로그 찾기"
        className="field"
      />
      <ul className="mt-2 flex flex-wrap gap-1.5 py-1">
        {shown.map((l) => (
          <li key={l.id}>
            <LogChip log={l} on={selected.includes(l.id)} onClick={() => toggle(l.id)} />
          </li>
        ))}
        {matched.length === 0 && <li className="text-xs text-muted">찾는 로그가 없습니다.</li>}
      </ul>

      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        {!expanded && matched.length > PREVIEW && (
          <button type="button" onClick={() => setExpanded(true)} className="hover:text-ink">
            더보기… <span className="tabular-nums">({matched.length - PREVIEW})</span>
          </button>
        )}
        {expanded && pages > 1 && (
          <span className="flex items-center gap-2 tabular-nums">
            <button
              type="button"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
              aria-label="이전 쪽"
              className="px-1 hover:text-ink disabled:opacity-30"
            >
              ‹
            </button>
            {current + 1} / {pages}
            <button
              type="button"
              onClick={() => setPage(current + 1)}
              disabled={current === pages - 1}
              aria-label="다음 쪽"
              className="px-1 hover:text-ink disabled:opacity-30"
            >
              ›
            </button>
          </span>
        )}
        {expanded && matched.length > PREVIEW && (
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              setPage(0);
            }}
            className="hover:text-ink"
          >
            접기
          </button>
        )}
      </div>
    </div>
  );
}

function LogChip({
  log,
  on,
  onClick,
  label,
  remove,
}: {
  log: GalleryLogRef;
  on: boolean;
  onClick: () => void;
  label?: string;
  /** 고른 로그 줄: 누르면 빠진다는 표시(×)를 붙인다 */
  remove?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={remove ? undefined : on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 rounded-lg py-1 pr-2.5 pl-1 text-[12px] transition-colors",
        on ? "bg-primary text-primary-foreground shadow-sm" : "bg-wash hover:bg-line-soft",
      )}
    >
      {/* 날짜는 작은 딱지로 따로 */}
      <span
        className={cn(
          "rounded-md px-1.5 py-0.5 text-[10.5px] tabular-nums",
          on ? "bg-primary-foreground/15 text-primary-foreground/80" : "bg-paper text-muted",
        )}
      >
        {formatLogDate(log.logDate)}
      </span>
      <span className="max-w-[12rem] truncate">{log.title ?? "무제"}</span>
      {remove ? (
        <X aria-hidden className="-ml-0.5 size-3.5 shrink-0" />
      ) : (
        on && <Check aria-hidden className="-ml-0.5 size-3.5 shrink-0" />
      )}
    </button>
  );
}
