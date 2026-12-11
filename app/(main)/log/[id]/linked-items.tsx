"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Paperclip } from "lucide-react";
import { dayKey } from "@/lib/time";
import type { LogLinkedItem } from "@/lib/types";
import { HeaderPopup } from "./header-tools";

const KIND = {
  document: { label: "Documents", href: (id: number) => `/documents/${id}` },
  board: { label: "Archive", href: (id: number) => `/board/${id}` },
} as const;

/**
 * 로그 헤더의 "이어진 글" 버튼. 이 로그를 고른 문서·아카이브 글을 펼쳐 보이고, 누르면 그 글로 간다.
 * 이어진 글이 없으면 아무것도 그리지 않는다.
 */
export function LinkedItems({ items }: { items: LogLinkedItem[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // 바깥 클릭 / Esc 로 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !popRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;
  const groups = (["board", "document"] as const)
    .map((kind) => ({ kind, items: items.filter((it) => it.kind === kind) }))
    .filter((g) => g.items.length > 0);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`이어진 글 ${items.length}개`}
        title="이어진 문서·아카이브 글"
        // 배포용: 헤더의 다른 아이콘 버튼(책갈피)과 같은 둥근 버튼
        className={`flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-[11px] tabular-nums transition-colors ${
          open ? "bg-primary text-primary-foreground hover:bg-primary" : "text-muted hover:bg-wash hover:text-ink"
        }`}
      >
        <Paperclip aria-hidden className="size-4" />
        {items.length}
      </button>
      {open && (
        <HeaderPopup>
        <div ref={popRef} className="box-pop absolute top-full right-0 z-30 mt-2 w-72 max-w-[calc(100vw-2.5rem)] bg-paper p-1.5">
          {groups.map((g) => (
            <section key={g.kind} className="py-1">
              <p className="px-2.5 pb-1 text-[11px] text-muted">{KIND[g.kind].label}</p>
              <ul className="thin-scroll max-h-64 overflow-y-auto">
                {g.items.map((it) => (
                  <li key={`${it.kind}-${it.id}`}>
                    <Link
                      href={KIND[it.kind].href(it.id)}
                      onClick={() => setOpen(false)}
                      className="flex items-baseline gap-3 rounded-md px-2.5 py-1.5 text-[13px] transition-colors hover:bg-wash"
                    >
                      <span className="min-w-0 flex-1 truncate">{it.title}</span>
                      <span className="shrink-0 text-[11px] text-muted tabular-nums">{dayKey(it.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        </HeaderPopup>
      )}
    </div>
  );
}
