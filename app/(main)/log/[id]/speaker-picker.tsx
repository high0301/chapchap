"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { animate } from "animejs";
import { Avatar } from "@/app/components/avatar";
import { StatusDot } from "@/app/components/status-dot";
import type { CharacterRef } from "@/lib/types";

export type Speaker = { kind: "narration" } | { kind: "character"; characterId: number };

type Props = {
  characters: CharacterRef[];
  value: Speaker;
  onChange: (s: Speaker) => void;
};

/** 글쓰기 칸 왼쪽의 화자 선택 버튼. 누르면 위로 메뉴가 열린다. */
export function SpeakerPicker({ characters, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const current = value.kind === "character" ? characters.find((c) => c.id === value.characterId) : undefined;

  const options: { key: string; speaker: Speaker; label: string; character?: CharacterRef }[] = [
    ...characters.map((c) => ({
      key: `c${c.id}`,
      speaker: { kind: "character" as const, characterId: c.id },
      label: c.name,
      character: c,
    })),
    { key: "narration", speaker: { kind: "narration" }, label: "지문" },
  ];

  // 바깥 클릭 / Esc 로 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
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

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!open || !menu) return;
    // 메뉴 상자만 아래에서 위로 스윽 올라온다. 안쪽 항목은 따로 움직이지 않는다.
    const anim = animate(menu, {
      opacity: [0, 1],
      translateY: [14, 0],
      duration: 320,
      ease: "outCubic",
    });
    menu.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    return () => {
      anim.revert();
    };
  }, [open]);

  function onMenuKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const buttons = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? Math.min(buttons.length - 1, i + 1) : Math.max(0, i - 1);
    buttons[next]?.focus();
  }

  return (
    <div ref={rootRef} className="relative shrink-0 pb-[1px]">
      <span className="mb-1 block text-center text-[10px] text-muted">
        {current ? "캐릭터" : "화자 선택"}
      </span>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`화자 선택: ${current?.name ?? "지문"}`}
        onClick={() => setOpen((o) => !o)}
        className="box-soft flex size-14 items-center justify-center overflow-hidden bg-paper transition-colors hover:bg-wash"
      >
        {current ? (
          <Avatar character={current} size={46} className="border-line-soft" />
        ) : (
          <NarrationGlyph />
        )}
      </button>

      {open && (
        <ul
          ref={menuRef}
          id={menuId}
          role="listbox"
          aria-label="화자"
          onKeyDown={onMenuKey}
          className="absolute bottom-full left-0 z-20 mb-2 w-60 box-pop bg-paper py-1"
        >
          {characters.length === 0 && (
            <li className="rule-b px-3 py-2.5 text-xs leading-relaxed text-muted [--rule-inset:0.75rem]">
              이 로그에 등록된 내 캐릭터가 없습니다. 로그 Edit 에서 추가할 수 있습니다.
            </li>
          )}
          {options.map((o) => {
            const selected =
              o.speaker.kind === value.kind &&
              (o.speaker.kind === "narration" ||
                (value.kind === "character" && o.speaker.characterId === value.characterId));
            return (
              <li key={o.key} className={o.speaker.kind === "narration" && characters.length ? "rule-t [--rule-inset:0.75rem]" : ""}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(o.speaker);
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-wash focus:bg-wash focus:outline-none ${
                    selected ? "font-semibold" : ""
                  }`}
                >
                  {o.character ? <Avatar character={o.character} size={30} /> : <NarrationGlyph small />}
                  <span className="flex-1 truncate">{o.label}</span>
                  {selected && <StatusDot state="on" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function NarrationGlyph({ small }: { small?: boolean }) {
  return (
    <span
      className={`flex items-center justify-center font-bold ${small ? "size-[30px] rounded-md bg-wash text-[11px]" : "text-[13px]"}`}
      aria-hidden
    >
      지문
    </span>
  );
}
