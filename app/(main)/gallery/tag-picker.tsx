"use client";

import { useState } from "react";
import { GALLERY_TAG_MAX, normalizeTag, type GalleryTag } from "@/lib/types";

/** 이미지에 붙일 태그를 고르는 칸. 입력해서 새로 만들거나, 저장된 태그를 눌러 붙인다. 입력한 글자로 목록도 거른다. */
export function TagPicker({
  tags,
  selected,
  onChange,
  prefix = "#",
}: {
  tags: GalleryTag[];
  selected: string[];
  onChange: (names: string[]) => void;
  /** 칩 이름 앞에 붙이는 글자 */
  prefix?: string;
}) {
  const [q, setQ] = useState("");
  const name = normalizeTag(q);
  const query = name.toLowerCase();
  // 아직 저장 전인 새 태그도 저장된 태그와 같이 보인다.
  const all = [...selected.filter((n) => !tags.some((t) => t.name === n)), ...tags.map((t) => t.name)];
  const shown = query ? all.filter((n) => n.toLowerCase().includes(query)) : all;

  function add() {
    if (!name) return;
    // 대소문자만 다른 태그가 이미 있으면 그걸 쓴다.
    const picked = all.find((n) => n.toLowerCase() === query) ?? name;
    if (!selected.includes(picked)) onChange([...selected, picked]);
    setQ("");
  }

  return (
    <div className="mt-2">
      <div className="flex items-end gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            // 한글 조합 중 Enter 는 글자 확정용이라 건너뛴다. 폼 제출도 막는다.
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }}
          maxLength={GALLERY_TAG_MAX}
          placeholder="입력 후 Enter 로 추가 · 아래에서 고르기"
          aria-label="태그 입력"
          className="field"
        />
        <button
          type="button"
          onClick={add}
          disabled={!name}
          className="label-caps shrink-0 pb-1 text-[10px] text-muted hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
        >
          추가
        </button>
      </div>
      <ul className="thin-scroll mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto py-1">
        {shown.map((n) => {
          const on = selected.includes(n);
          return (
            <li key={n}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((s) => s !== n) : [...selected, n])}
                className={`rounded-full border px-2.5 py-1 text-[12px] transition-colors ${
                  on ? "border-transparent bg-ink text-paper" : "border-transparent bg-wash hover:bg-line-soft"
                }`}
              >
                {prefix}
                {n}
              </button>
            </li>
          );
        })}
        {all.length === 0 && <li className="text-xs text-muted">아직 만든 태그가 없습니다.</li>}
        {all.length > 0 && shown.length === 0 && <li className="text-xs text-muted">Enter 로 새 태그를 만듭니다.</li>}
      </ul>
    </div>
  );
}
