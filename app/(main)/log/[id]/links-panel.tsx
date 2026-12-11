"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate } from "animejs";
import { LinkCard } from "@/app/components/link-card";
import type { LogLinkEntry } from "@/lib/data";
import { formatShort } from "@/lib/time";

type Props = {
  logId: number;
  /** 탭(채팅 페이지)이 있으면 글마다 어느 탭인지 적는다. 없으면 null */
  pageName: ((pageId: number | null) => string) | null;
  onClose: () => void;
  onJump: (postId: number, pageId: number | null) => void;
};

/**
 * 화면 오른쪽에 떠 있는 링크 모아보기: 이 로그에서 링크를 건 글들(모든 탭)과 그 링크.
 * 열 때마다 서버에서 받는다. 글 이름 줄을 누르면 그 글로 이동하고, 카드를 누르면 링크를 새 탭에서 연다.
 */
export function LinksPanel({ logId, pageName, onClose, onJump }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [entries, setEntries] = useState<LogLinkEntry[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`/api/logs/${logId}/links`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { entries: LogLinkEntry[] };
        if (alive) setEntries(data.entries);
      } catch {
        if (alive) setError(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [logId]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = animate(el, { translateX: ["100%", "0%"], duration: 420, ease: "outQuart" });
    return () => {
      a.revert();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const count = entries?.reduce((n, e) => n + e.links.length, 0) ?? 0;

  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="min-w-0 flex-1" onClick={onClose} aria-hidden />
      <aside
        ref={ref}
        aria-label="링크 모아보기"
        className="flex h-full w-full shrink-0 flex-col border-l border-line bg-paper/95 shadow-[-12px_0_40px_rgba(0,0,0,0.06)] backdrop-blur-sm sm:w-[22rem]"
      >
        <div className="rule-b flex h-16 shrink-0 items-center justify-between px-5 [--rule-inset:1.25rem]">
          <span className="label-caps text-[11px]">
            Links {entries && <span className="text-muted tabular-nums">{count}</span>}
          </span>
          <button onClick={onClose} className="text-[11px] text-muted hover:text-ink" aria-label="링크 모아보기 닫기">
            닫기
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
          {error ? (
            <p className="px-5 py-10 text-center text-xs text-muted">링크를 불러오지 못했습니다.</p>
          ) : entries === null ? (
            <p className="px-5 py-10 text-center text-xs text-muted">불러오는 중…</p>
          ) : entries.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs leading-relaxed text-muted">
              아직 링크를 건 글이 없습니다.
              <br />
              글쓰기 칸의 &lsquo;링크&rsquo;를 눌러 걸 수 있습니다.
            </p>
          ) : (
            <ul>
              {entries.map((e) => (
                <li key={e.postId} className="rule-b px-5 py-4 [--rule-inset:1.25rem]">
                  <button
                    onClick={() => onJump(e.postId, e.pageId)}
                    className="group flex w-full items-baseline gap-2 text-left"
                    title="이 글로 이동"
                  >
                    <span className={`truncate text-[13px] group-hover:underline ${e.kind === "narration" ? "font-bold" : "font-semibold"}`}>
                      {e.name ?? "지문"}
                    </span>
                    {pageName && <span className="shrink-0 text-[10.5px] text-muted">{pageName(e.pageId)}</span>}
                    <span className="ml-auto shrink-0 text-[10.5px] text-muted tabular-nums">{formatShort(e.createdAt)}</span>
                  </button>
                  <ul className="mt-2 space-y-2">
                    {e.links.map((l, i) => (
                      <li key={i}>
                        <LinkCard url={l.url} label={l.label} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
