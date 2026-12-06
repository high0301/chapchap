"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { CustomEmojiImg } from "./custom-emoji-img";
import { CUSTOM_EMOJI_NAME_CHARS, customEmojiUrl, type CustomEmoji } from "@/lib/types";
import { useCustomEmojis } from "./custom-emoji-store";

type Field = HTMLInputElement | HTMLTextAreaElement;

// 글자를 쓰는 칸만. 비밀번호·숫자·파일 칸 등은 뺀다. data-no-emoji 를 붙인 칸(팝업 속 검색칸 포함)도 뺀다.
const TEXT_INPUT_TYPES = new Set(["text", "search", ""]);
const isField = (el: EventTarget | null): el is Field =>
  (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(el.getAttribute("type") ?? ""))) &&
  !el.readOnly &&
  !el.disabled &&
  !el.closest("[data-no-emoji]");

/**
 * 커서 바로 앞의 ":검색어" (앞이 글자의 시작이거나 공백·문장부호일 때만). ":" 하나만 쳐도 뜨고,
 * 띄어쓰기 등 이름에 못 쓰는 글자를 치면 맞지 않게 되어 바로 닫힌다. 10:30 · https: 처럼 앞이 글자면 뜨지 않는다.
 */
const QUERY_RE = new RegExp(`(?:^|[^${CUSTOM_EMOJI_NAME_CHARS}:]):([${CUSTOM_EMOJI_NAME_CHARS}]{0,32})$`);
/** 팝업 크기. 이모지는 가로로 늘어놓고, 너비가 차면 줄을 바꾸며, 높이가 차면 목록 안에서 스크롤한다. */
const POPUP_MAX_W = 288;
const GRID_MAX_H = 200;
/** 아래·위 어디에 띄울지 정할 때 쓰는 팝업 높이 어림값 (검색칸 + 목록 + 이름 줄) */
const POPUP_EST_H = 36 + GRID_MAX_H + 28;

/** 이름이 q 로 시작하는 것 → 이름에 q 가 든 것 → 분류에 q 가 든 것 순. q 가 비었으면 모두. */
function filterEmojis(list: CustomEmoji[], q: string) {
  if (!q) return list;
  return [
    ...list.filter((e) => e.name.startsWith(q)),
    ...list.filter((e) => !e.name.startsWith(q) && e.name.includes(q)),
    ...list.filter((e) => !e.name.includes(q) && e.category.toLowerCase().includes(q)),
  ];
}
const normalizeQuery = (v: string) => v.normalize("NFC").trim().toLowerCase().replace(/^:|:$/g, "");

type Open = { field: Field; start: number; end: number; query: string; rect: DOMRect };

/**
 * 사이트의 모든 글 입력칸에서 ":" 를 치면 커스텀 이모지 팝업을 띄워 고르게 한다.
 * ":" 뒤에 이어 친 글자로 거르고, 팝업 위 검색칸에서 따로 찾을 수도 있다. 띄어쓰기를 치면 닫힌다.
 * 고르면 ":이름: " 으로 채워 넣고, 글을 보여 줄 때 EmojiText 가 그림으로 바꾼다.
 * ↑↓ 로 한 줄씩, Tab·Shift+Tab 으로 한 칸씩 옮기고 Enter 로 고르며, Esc 로 닫는다.
 */
export function EmojiAutocomplete() {
  const emojis = useCustomEmojis();
  const [open, setOpen] = useState<Open | null>(null);
  const [active, setActive] = useState(0);
  /** 팝업 검색칸에 직접 친 검색어. null 이면 칸의 ":" 뒤 글자를 따른다. */
  const [search, setSearch] = useState<string | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const pickRef = useRef<(o: Open, e: CustomEmoji) => void>(() => {});
  const navigatedRef = useRef(false);

  const query = search ?? open?.query ?? "";
  const items = open && emojis ? filterEmojis(emojis, query) : [];

  /** 키 하나로 고른 칸을 옮긴다. ↑↓ 는 한 줄(한 줄에 든 개수만큼), Tab 은 한 칸. 옮겼으면 true. */
  function move(key: string, n: number) {
    if (n === 0) return false;
    let cols = 1;
    const grid = gridRef.current;
    const first = grid?.firstElementChild as HTMLElement | null;
    if (grid && first) {
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      cols = Math.max(1, Math.floor((grid.clientWidth + gap) / (first.offsetWidth + gap)));
    }
    const step = key === "ArrowDown" ? cols : key === "ArrowUp" ? -cols : key === "Tab+" ? 1 : key === "Tab-" ? -1 : 0;
    if (!step) return false;
    // 처음·끝을 넘으면 반대쪽으로 돈다.
    setActive((a) => (a + step < 0 ? n - 1 : a + step >= n ? 0 : a + step));
    return true;
  }

  const ref = useRef({ open, active, emojis, items, search, move });
  useEffect(() => {
    ref.current = { open, active, emojis, items, search, move };
  });

  useEffect(() => {
    let pickOnCompositionEnd = false;
    let pickedAt = 0;

    function find(field: Field): Open | null {
      const caret = field.selectionStart;
      if (!ref.current.emojis?.length || caret === null || caret !== field.selectionEnd) return null;
      const m = QUERY_RE.exec(field.value.slice(0, caret));
      if (!m) return null;
      const q = m[1];
      return { field, start: caret - q.length - 1, end: caret, query: q, rect: field.getBoundingClientRect() };
    }
    function close() {
      setOpen(null);
      setSearch(null);
    }
    function update(field: Field) {
      const next = find(field);
      const prev = ref.current.open;
      if (!next) return prev && close();
      if (prev?.field !== field || prev.start !== next.start || prev.query !== next.query) {
        setActive(0);
        // 칸에 다시 치기 시작하면 팝업 검색어 대신 칸의 글자를 따른다.
        setSearch(null);
        // ":" 만 친 상태에서는 화살표로 고르기 전까지 Enter·Tab 을 가로채지 않는다. ("예시:" 뒤 줄바꿈 등)
        navigatedRef.current = false;
      }
      setOpen(next);
    }
    function pick(o: Open, e: CustomEmoji) {
      const insert = `:${e.name}: `;
      const value = o.field.value.slice(0, o.start) + insert + o.field.value.slice(o.end);
      close();
      pickedAt = Date.now();
      o.field.focus();
      if (o.field.maxLength >= 0 && value.length > o.field.maxLength) return;
      // React 가 관리하는 칸이라 값만 바꾸면 되돌아간다. 원래 setter 로 넣고 input 이벤트를 보낸다.
      const proto = o.field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(o.field, value);
      o.field.dispatchEvent(new Event("input", { bubbles: true }));
      const caret = o.start + insert.length;
      o.field.setSelectionRange(caret, caret);
    }
    pickRef.current = pick;

    const onInput = (e: Event) => (isField(e.target) ? update(e.target) : undefined);
    const onKey = (e: KeyboardEvent) => {
      // 한글 입력 중 Enter 로 고른 뒤 따라오는 Enter 가 글을 보내지 않게 한 번 더 막는다.
      if (e.key === "Enter" && Date.now() - pickedAt < 100) return void (e.preventDefault(), e.stopPropagation());
      const { open: o, items: list, active: a, search: s } = ref.current;
      if (!o || e.target !== o.field) return;
      const bare = !(s ?? o.query) && !navigatedRef.current;
      if (e.isComposing) {
        // 한글을 조합하는 중이면 조합이 끝난 뒤에 고른다.
        if (e.key !== "Enter") return;
        pickOnCompositionEnd = true;
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || (e.key === "Tab" && !bare)) {
        if (!ref.current.move(e.key === "Tab" ? (e.shiftKey ? "Tab-" : "Tab+") : e.key, list.length)) return;
        navigatedRef.current = true;
      } else if (e.key === "Enter") {
        if (bare || !list[a]) return void close();
        pick(o, list[a]);
      } else if (e.key === "Escape") {
        close();
      } else return;
      // 칸의 원래 동작(전송, 대화상자 닫기 등)보다 먼저 받는다.
      e.preventDefault();
      e.stopPropagation();
    };
    const onCompositionEnd = (e: CompositionEvent) => {
      if (!pickOnCompositionEnd || !isField(e.target)) return;
      pickOnCompositionEnd = false;
      const o = find(e.target);
      const list = o && ref.current.emojis ? filterEmojis(ref.current.emojis, o.query) : [];
      if (o && list.length) pick(o, list[Math.min(ref.current.active, list.length - 1)]);
    };
    // 글자를 쓰지 않고 커서만 옮겨도 다시 본다.
    const onMove = (e: Event) => {
      if (e instanceof KeyboardEvent && !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      if (isField(e.target) && (ref.current.open || e.target === document.activeElement)) update(e.target);
    };
    // 칸에서도 팝업에서도 포커스가 빠져나가면 닫는다. 칸 ↔ 팝업 검색칸 사이를 오가는 건 그대로 둔다.
    const onBlur = (e: FocusEvent) => {
      const o = ref.current.open;
      if (!o) return;
      const from = e.target as Node;
      if (from !== o.field && !popupRef.current?.contains(from)) return;
      const to = e.relatedTarget as Node | null;
      if (to && (to === o.field || popupRef.current?.contains(to))) return;
      close();
    };
    const onScroll = (e: Event) => {
      const o = ref.current.open;
      // 팝업 속 목록을 스크롤하는 건 자리를 다시 잴 필요가 없다.
      if (!o || (e.target instanceof Node && popupRef.current?.contains(e.target))) return;
      setOpen({ ...o, rect: o.field.getBoundingClientRect() });
    };
    document.addEventListener("input", onInput, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onMove, true);
    document.addEventListener("pointerup", onMove, true);
    document.addEventListener("compositionend", onCompositionEnd, true);
    document.addEventListener("focusout", onBlur, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onMove, true);
      document.removeEventListener("pointerup", onMove, true);
      document.removeEventListener("compositionend", onCompositionEnd, true);
      document.removeEventListener("focusout", onBlur, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // 키로 옮긴 칸이 목록 밖이면 보이게 스크롤한다.
  useEffect(() => {
    gridRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;
  const current = items[Math.min(active, items.length - 1)];
  // 칸 바로 아래에, 아래 자리가 모자라면 위에 띄운다.
  const below = open.rect.bottom + 4 + POPUP_EST_H <= window.innerHeight;
  const left = Math.max(8, Math.min(open.rect.left, window.innerWidth - POPUP_MAX_W - 8));
  const closeAndFocus = () => {
    setOpen(null);
    setSearch(null);
    open.field.focus();
  };

  return (
    <div
      ref={popupRef}
      data-no-emoji
      style={{
        left,
        maxWidth: Math.min(POPUP_MAX_W, window.innerWidth - 16),
        ...(below ? { top: open.rect.bottom + 4 } : { bottom: window.innerHeight - open.rect.top + 4 }),
      }}
      className="fixed z-[100] w-max min-w-56 box-pop overflow-hidden bg-paper"
      // 이모지를 눌러도 칸(또는 검색칸)의 포커스가 빠지지 않게 한다. 검색칸을 누르는 것만 그대로 둔다.
      onPointerDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      }}
    >
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setSearch(normalizeQuery(e.target.value));
          setActive(0);
          navigatedRef.current = true;
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") return void (e.preventDefault(), e.stopPropagation(), closeAndFocus());
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            if (current) pickRef.current(open, current);
            return;
          }
          const key = e.key === "Tab" ? (e.shiftKey ? "Tab-" : "Tab+") : e.key;
          if (move(key, items.length)) e.preventDefault();
        }}
        placeholder="이모지 검색"
        aria-label="커스텀 이모지 검색"
        className="m-1.5 block w-[calc(100%-0.75rem)] rounded-md bg-wash px-2.5 py-1.5 text-[12px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
      />
      {items.length === 0 ? (
        <p className="px-2.5 py-3 text-[11px] text-muted">찾는 이모지가 없습니다.</p>
      ) : (
        <ul
          ref={gridRef}
          role="listbox"
          aria-label="커스텀 이모지"
          aria-activedescendant={current ? `emoji-ac-${current.id}` : undefined}
          className="thin-scroll flex flex-wrap gap-1 overflow-y-auto p-1.5"
          style={{ maxHeight: GRID_MAX_H }}
        >
          {items.map((e, i) => (
            <li
              key={e.id}
              id={`emoji-ac-${e.id}`}
              role="option"
              aria-selected={i === active}
              aria-label={`:${e.name}:`}
              title={`:${e.name}:`}
              onPointerEnter={() => setActive(i)}
              onClick={() => pickRef.current(open, e)}
              className={cx(
                "flex h-9 min-w-9 shrink-0 cursor-pointer items-center px-0.5 justify-center rounded transition-colors",
                i === active ? "bg-wash ring-1 ring-ink" : "hover:bg-wash",
              )}
            >
              <CustomEmojiImg
                src={customEmojiUrl(e.id)}
                alt=""
                loading="lazy"
                className="object-contain"
                normal="size-7"
                wide="h-auto w-auto max-h-8 max-w-28"
              />
            </li>
          ))}
        </ul>
      )}
      <div className="rule-t flex h-7 items-center gap-2 px-2.5 text-[11px] [--rule-inset:0.625rem]">
        {current ? (
          <>
            <span className="truncate">:{current.name}:</span>
            {current.category && <span className="ml-auto shrink-0 text-[10px] text-muted">{current.category}</span>}
          </>
        ) : (
          <span className="text-muted">이름을 이어서 입력하거나 위에서 검색</span>
        )}
        <span className={cx("shrink-0 text-[10px] text-muted tabular-nums", !current?.category && "ml-auto")}>{items.length}</span>
      </div>
    </div>
  );
}
