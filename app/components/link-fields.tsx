"use client";

import { BOARD_LINK_LABEL_MAX, BOARD_LINK_URL_MAX, BOARD_LINKS_MAX, type BoardLink } from "@/lib/types";

/** 링크 칸들: 이름 + 주소 (아카이브 게시물·로그 글·핸드아웃). + 로 줄을 더하고 × 로 뺀다. max: 줄 수 상한 */
export function LinkFields({
  links,
  onChange,
  max = BOARD_LINKS_MAX,
}: {
  links: BoardLink[];
  onChange: (links: BoardLink[]) => void;
  max?: number;
}) {
  const edit = (i: number, patch: Partial<BoardLink>) => onChange(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="mt-2">
      <ul>
        {links.map((l, i) => (
          <li key={i} className="flex items-center gap-2 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-1.5">
            <input
              value={l.label}
              onChange={(e) => edit(i, { label: e.target.value })}
              maxLength={BOARD_LINK_LABEL_MAX}
              placeholder="이름 (예: 원본 트윗)"
              aria-label={`링크 ${i + 1} 이름`}
              className="w-36 shrink-0 bg-transparent py-1 text-sm placeholder:text-muted/70 focus:outline-none sm:w-44"
            />
            <input
              // type="url" 은 https:// 없이 붙여 넣은 주소를 막으므로 글자 칸으로 둔다 (저장할 때 붙여 준다)
              inputMode="url"
              autoComplete="url"
              value={l.url}
              onChange={(e) => edit(i, { url: e.target.value })}
              maxLength={BOARD_LINK_URL_MAX}
              placeholder="https://"
              aria-label={`링크 ${i + 1} 주소`}
              className="min-w-0 flex-1 bg-transparent py-1 text-sm placeholder:text-muted/70 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onChange(links.length > 1 ? links.filter((_, j) => j !== i) : [{ label: "", url: "" }])}
              aria-label={`링크 ${i + 1} 빼기`}
              className="shrink-0 px-1 text-lg leading-none text-muted hover:text-ink"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      {links.length < max && (
        <button
          type="button"
          onClick={() => onChange([...links, { label: "", url: "" }])}
          className="mt-2 flex items-center gap-1.5 text-[11px] text-muted hover:text-ink"
        >
          <span aria-hidden className="flex size-4 items-center justify-center border border-current text-[12px] leading-none">
            +
          </span>
          링크 더하기
        </button>
      )}
    </div>
  );
}
