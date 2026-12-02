"use client";

import { useState } from "react";
import { formatLogDate } from "@/lib/time";
import type { GalleryLogRef } from "@/lib/types";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** 이미지와 이어질 로그를 고르는 칸. 로그가 많아도 찾을 수 있게 제목/날짜로 거른다. */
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
  const query = q.trim().toLowerCase();
  const shown = query
    ? logs.filter((l) => (l.title ?? "무제").toLowerCase().includes(query) || l.logDate.includes(query))
    : logs;

  if (logs.length === 0) return <p className="mt-2 text-xs text-muted">아직 로그가 없습니다.</p>;

  return (
    <div className="mt-2">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="제목·날짜로 찾기"
        aria-label="로그 찾기"
        className="field"
      />
      <ul className="thin-scroll mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto py-1">
        {shown.map((l) => {
          const on = selected.includes(l.id);
          return (
            <li key={l.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((id) => id !== l.id) : [...selected, l.id])}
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
                  {formatLogDate(l.logDate)}
                </span>
                <span className="max-w-[12rem] truncate">{l.title ?? "무제"}</span>
                {on && <Check aria-hidden className="-ml-0.5 size-3.5 shrink-0" />}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="text-xs text-muted">찾는 로그가 없습니다.</li>}
      </ul>
    </div>
  );
}
