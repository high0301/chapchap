"use client";

import { useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ImagePlus, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/app/components/button";
import { cn } from "@/lib/utils";
import {
  STICKER_ALL,
  STICKER_LAYERS,
  STICKER_PINS,
  STICKER_SCROLL_Y_MAX,
  STICKER_W_MAX,
  STICKER_W_MIN,
  STICKERS_MAX,
  stickerOnPage,
  stickerUrl,
  stickerWidthCss,
  type Sticker,
} from "@/lib/stickers";
import { usePageKey, type BgSpace } from "./page-background";
import { saveStickers, uploadSticker } from "./sticker-actions";

/*
  배포용: 스티커 장식 (lib/stickers.ts). 스티커마다 화면에 고정(fixed)하거나 글과 함께 스크롤(scroll)되게 붙인다.
  - 보기: 글 뒤(배경 위·본문 아래)와 글 앞(본문 위·사이드바 아래, 눌리지 않음) 두 층에 그린다.
    scroll 스티커는 지금 페이지의 스크롤 영역(.site-body 안의 <main>) 안에 그려 글과 같이 움직인다.
  - 편집: 부가 메뉴의 "스티커 꾸미기"로 켠다. 끌어서 옮기고, 오른쪽 아래 손잡이로 크기를, 위쪽 손잡이로 회전을 바꾼다.
    편집하는 동안 다른 페이지로 옮겨 가도 고친 내용이 남는다 (layout 에 있어 바뀌지 않는다). 저장해야 반영된다.
*/

// ---------- 편집 중인지 (부가 메뉴 버튼과 스티커 층이 같이 본다) ----------
let editing = false;
const listeners = new Set<() => void>();
const setEditing = (v: boolean) => {
  editing = v;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const useEditing = () => useSyncExternalStore(subscribe, () => editing, () => false);

/** 부가 메뉴 안의 "스티커 꾸미기" 버튼 (회원만) */
export function StickerEditButton({ className }: { className?: string }) {
  const on = useEditing();
  return (
    <button
      type="button"
      onClick={() => {
        setEditing(!on);
        // 부가 메뉴(Popover)를 닫아 화면을 비운다
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      }}
      aria-pressed={on}
      className={className}
    >
      {on ? "스티커 꾸미기 끝내기" : "스티커 꾸미기"}
    </button>
  );
}

/** 지금 페이지의 스크롤 영역. 페이지가 바뀌어 <main> 이 바뀌면 다시 찾는다. */
function useScrollRoot() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const body = document.querySelector(".site-body");
    // React 가 <main> 을 다 붙이기(hydration) 전에 스티커 층을 끼워 넣으면 서버 HTML 과 달라져 오류가 난다.
    // React 는 붙인 DOM 에 __reactFiber$… 값을 남기므로, 그 값이 생길 때까지 다음 프레임에 다시 본다.
    let frame = 0;
    const hydrated = (m: HTMLElement) => Object.keys(m).some((k) => k.startsWith("__reactFiber$"));
    const find = () => {
      cancelAnimationFrame(frame);
      const m = document.querySelector<HTMLElement>(".site-body main");
      if (m && !hydrated(m)) {
        frame = requestAnimationFrame(find);
        return;
      }
      setEl(m);
    };
    find();
    if (!body) return () => cancelAnimationFrame(frame);
    const mo = new MutationObserver(find);
    mo.observe(body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return el;
}

const imgClass = (s: Sticker) => cn("absolute max-w-none select-none", !s.mobile && "max-md:hidden");
const transform = (s: Sticker) => `translate(-50%, -50%) rotate(${s.rot}deg)`;

/** 보기 자리: fixed 는 화면 %, scroll 은 스크롤 영역 안에서 가로 %·세로 px */
function stickerStyle(s: Sticker): CSSProperties {
  return {
    left: `${s.x}%`,
    top: s.pin === "fixed" ? `${s.y}%` : `${s.y}px`,
    width: stickerWidthCss(s.w),
    transform: transform(s),
  };
}

function StickerImgs({ list }: { list: Sticker[] }) {
  return list.map((s) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={s.id} src={stickerUrl(s)} alt="" draggable={false} className={imgClass(s)} style={stickerStyle(s)} />
  ));
}

export function Stickers({ stickers, spaces, canEdit }: { stickers: Sticker[]; spaces: BgSpace[]; canEdit: boolean }) {
  const page = usePageKey(spaces);
  const on = useEditing() && canEdit;
  const root = useScrollRoot();
  if (on) return <StickerEditor initial={stickers} page={page} root={root} />;
  const here = stickers.filter((s) => stickerOnPage(s, page));
  // 스크롤 영역을 못 찾은 페이지에서는 scroll 스티커도 화면 기준으로 그린다 (세로 px 그대로)
  const fixed = here.filter((s) => s.pin === "fixed" || !root);
  const scroll = root ? here.filter((s) => s.pin === "scroll") : [];
  const layer = (key: Sticker["layer"]) => (
    <div aria-hidden className={cn("pointer-events-none fixed inset-0 overflow-hidden", key === "back" ? "z-0" : "z-30")}>
      <StickerImgs list={fixed.filter((s) => s.layer === key)} />
    </div>
  );
  return (
    <>
      {fixed.length > 0 && (
        <>
          {layer("back")}
          {layer("front")}
        </>
      )}
      {root && scroll.length > 0 && <ScrollStickers root={root} list={scroll} />}
    </>
  );
}

/**
 * 글과 함께 스크롤되는 스티커: 스크롤 영역 맨 위에 높이 0 인 층을 넣고 그 안에 놓는다.
 * 글 뒤 층은 z-index -1 로 본문 아래에 깔리도록 스크롤 영역을 쌓임 맥락(isolation)으로 만든다.
 * 옆으로 삐져나간 스티커가 가로 스크롤을 만들지 않게 가로 넘침은 숨긴다.
 */
function ScrollStickers({ root, list }: { root: HTMLElement; list: Sticker[] }) {
  useLayoutEffect(() => {
    const prev = { position: root.style.position, isolation: root.style.isolation, overflowX: root.style.overflowX };
    if (getComputedStyle(root).position === "static") root.style.position = "relative";
    root.style.isolation = "isolate";
    root.style.overflowX = "hidden";
    return () => {
      Object.assign(root.style, prev);
    };
  }, [root]);
  const layer = (key: Sticker["layer"]) => (
    <div aria-hidden className={cn("pointer-events-none absolute top-0 left-0 h-0 w-full", key === "back" ? "-z-10" : "z-30")}>
      <StickerImgs list={list.filter((s) => s.layer === key)} />
    </div>
  );
  return createPortal(
    <>
      {layer("back")}
      {layer("front")}
    </>,
    root,
  );
}

type Drag =
  | { kind: "move"; id: string; px: number; py: number; x: number; y: number; pin: Sticker["pin"] }
  | { kind: "resize"; id: string; cx: number; cy: number; dist: number; w: number }
  | { kind: "rotate"; id: string; cx: number; cy: number };

/**
 * 편집 층: 모든 스티커를 화면 위 한 층에 그리고, scroll 스티커는 스크롤 영역의 지금 스크롤에 맞춰 화면 자리를 다시 셈한다.
 */
function StickerEditor({ initial, page, root }: { initial: Sticker[]; page: string; root: HTMLElement | null }) {
  const [list, setList] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const drag = useRef<Drag | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // 스크롤·창 크기가 바뀌면 scroll 스티커의 화면 자리를 다시 그린다
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const target: HTMLElement | Window = root ?? window;
    target.addEventListener("scroll", redraw, { passive: true });
    window.addEventListener("resize", redraw);
    return () => {
      target.removeEventListener("scroll", redraw);
      window.removeEventListener("resize", redraw);
    };
  }, [root]);
  const rootRef = useRef(root);
  useLayoutEffect(() => {
    rootRef.current = root;
  });

  /** 화면 위 가운데 자리(px) */
  const screenOf = (s: Sticker) => {
    const r = rootRef.current;
    if (s.pin === "fixed" || !r) {
      return s.pin === "fixed"
        ? { cx: (s.x / 100) * window.innerWidth, cy: (s.y / 100) * window.innerHeight }
        : { cx: (s.x / 100) * window.innerWidth, cy: s.y };
    }
    const rect = r.getBoundingClientRect();
    return { cx: rect.left + (s.x / 100) * r.clientWidth, cy: rect.top + s.y - r.scrollTop };
  };
  /** 화면 자리(px) → 저장할 자리 */
  const fromScreen = (pin: Sticker["pin"], cx: number, cy: number): Pick<Sticker, "x" | "y"> => {
    const r = rootRef.current;
    const pct = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 100) / 100;
    if (pin === "fixed") return { x: pct((cx / window.innerWidth) * 100), y: pct((cy / window.innerHeight) * 100) };
    if (!r) return { x: pct((cx / window.innerWidth) * 100), y: Math.round(Math.max(0, cy)) };
    const rect = r.getBoundingClientRect();
    return {
      x: pct(((cx - rect.left) / r.clientWidth) * 100),
      y: Math.round(Math.min(STICKER_SCROLL_Y_MAX, Math.max(0, cy - rect.top + r.scrollTop))),
    };
  };

  const here = list.filter((s) => stickerOnPage(s, page));
  const current = here.find((s) => s.id === selected) ?? null;
  const patch = (id: string, p: Partial<Sticker>) => setList((all) => all.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const remove = (id: string) => {
    setList((all) => all.filter((s) => s.id !== id));
    setSelected(null);
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (d.kind === "move") {
        // 잡았을 때의 화면 자리에서 포인터가 움직인 만큼 옮긴다
        patch(d.id, fromScreen(d.pin, d.x + (e.clientX - d.px), d.y + (e.clientY - d.py)));
      } else if (d.kind === "resize") {
        const dist = Math.hypot(e.clientX - d.cx, e.clientY - d.cy);
        const w = Math.round(Math.min(STICKER_W_MAX, Math.max(STICKER_W_MIN, (d.w * dist) / Math.max(d.dist, 1))));
        patch(d.id, { w });
      } else {
        // 위쪽 손잡이 기준 각도. 0°·±90°·180° 가까이 가면 붙는다.
        let rot = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI + 90;
        if (rot > 180) rot -= 360;
        const snap = [-180, -90, 0, 90, 180].find((a) => Math.abs(rot - a) < 4);
        patch(d.id, { rot: Math.round(snap ?? rot) });
      }
    };
    const onUp = () => {
      drag.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // fromScreen 은 rootRef 만 읽는다
  }, []);

  // 스티커·도구 줄 밖을 누르면 고른 것을 푼다
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement | null)?.closest("[data-sticker], [data-sticker-tools]")) setSelected(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);

  // 지우기·Esc 키
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
      if (e.key === "Escape") setSelected(null);
      if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        e.preventDefault();
        remove(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const centerOf = screenOf;

  function add(file: File) {
    if (list.length >= STICKERS_MAX) return setMessage(`스티커는 ${STICKERS_MAX}개까지 붙일 수 있습니다.`);
    setMessage(null);
    start(async () => {
      const form = new FormData();
      form.set("image", file);
      const r = await uploadSticker(form);
      if (r.error || !r.id || !r.v) return setMessage(r.error ?? "올리지 못했습니다.");
      // 지금 보이는 화면 가운데에 화면 고정으로 붙인다
      const s: Sticker = { id: r.id, v: r.v, page, pin: "fixed", x: 50, y: 50, w: 160, rot: 0, layer: "back", mobile: true };
      setList((all) => [...all, s]);
      setSelected(s.id);
    });
  }

  function save() {
    setMessage(null);
    start(async () => {
      const r = await saveStickers(list);
      if (r.error) return setMessage(r.error);
      setEditing(false);
    });
  }

  return (
    <>
      {/* 편집 층: 사이드바 위. 빈 곳은 눌러도 아래(페이지)로 지나가서 스크롤·이동을 그대로 할 수 있다. */}
      <div className="pointer-events-none fixed inset-0 z-[45] overflow-hidden outline-2 -outline-offset-2 outline-dashed outline-ink/25">
        {here.map((s) => {
          const on = s.id === selected;
          const at = screenOf(s);
          return (
            <div
              key={s.id}
              data-sticker
              className={cn("pointer-events-auto absolute cursor-move touch-none select-none", s.layer === "back" && !on && "opacity-80")}
              style={{ left: at.cx, top: at.cy, width: stickerWidthCss(s.w), transform: transform(s) }}
              onPointerDown={(e) => {
                e.preventDefault();
                setSelected(s.id);
                drag.current = { kind: "move", id: s.id, px: e.clientX, py: e.clientY, x: at.cx, y: at.cy, pin: s.pin };
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stickerUrl(s)} alt="" draggable={false} className="block w-full" />
              {on && (
                <>
                  <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-sm outline-2 outline-dashed outline-ink/70" />
                  {/* 회전 손잡이 */}
                  <button
                    type="button"
                    aria-label="돌리기"
                    title="끌어서 돌리기"
                    className="absolute -top-9 left-1/2 flex size-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-line-soft bg-paper text-ink shadow"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      drag.current = { kind: "rotate", id: s.id, ...centerOf(s) };
                    }}
                  >
                    <RotateCw aria-hidden className="size-3.5" />
                  </button>
                  {/* 크기 손잡이 */}
                  <button
                    type="button"
                    aria-label="크기 바꾸기"
                    title="끌어서 크기 바꾸기"
                    className="absolute -right-2.5 -bottom-2.5 size-5 cursor-nwse-resize rounded-full border-2 border-paper bg-ink shadow"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const c = centerOf(s);
                      drag.current = { kind: "resize", id: s.id, ...c, dist: Math.hypot(e.clientX - c.cx, e.clientY - c.cy), w: s.w };
                    }}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* 도구 줄 */}
      <div
        role="toolbar"
        aria-label="스티커 꾸미기"
        data-sticker-tools
        className="box-pop fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-2 bg-popover px-3 py-2 text-xs"
      >
        <Button size="sm" disabled={pending} onClick={() => fileRef.current?.click()}>
          <ImagePlus aria-hidden className="size-3.5" />
          스티커 더하기
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) add(f);
          }}
        />
        {current ? (
          <>
            <Seg
              label="붙일 곳"
              value={current.page === STICKER_ALL ? STICKER_ALL : "here"}
              options={[
                { key: "here", name: "이 페이지만" },
                { key: STICKER_ALL, name: "모든 페이지" },
              ]}
              onChange={(v) => patch(current.id, { page: v === STICKER_ALL ? STICKER_ALL : page })}
            />
            <Seg
              label="붙이는 방식"
              value={current.pin}
              options={STICKER_PINS}
              onChange={(pin) => {
                if (pin === current.pin) return;
                // 지금 화면에 보이는 자리를 그대로 두고 방식만 바꾼다
                const { cx, cy } = screenOf(current);
                patch(current.id, { pin, ...fromScreen(pin, cx, cy) });
              }}
            />
            <Seg label="놓을 층" value={current.layer} options={STICKER_LAYERS} onChange={(layer) => patch(current.id, { layer })} />
            <label className="flex items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                checked={current.mobile}
                onChange={(e) => patch(current.id, { mobile: e.target.checked })}
                className="accent-ink size-3.5"
              />
              휴대폰에서도
            </label>
            <button
              type="button"
              onClick={() => remove(current.id)}
              className="flex items-center gap-1 text-muted hover:text-danger"
              aria-label="이 스티커 지우기"
            >
              <Trash2 aria-hidden className="size-3.5" />
              지우기
            </button>
          </>
        ) : (
          <span className="text-muted">스티커를 누르면 고릅니다. 끌어서 옮기고 손잡이로 크기·회전을 바꿉니다.</span>
        )}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <Button size="sm" variant="subtle" disabled={pending} onClick={() => setEditing(false)}>
          취소
        </Button>
        <Button size="sm" variant="solid" disabled={pending} onClick={save}>
          {pending ? "저장 중…" : "저장"}
        </Button>
        {message && (
          <p role="status" className="w-full text-danger">
            {message}
          </p>
        )}
      </div>
    </>
  );
}

function Seg<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K;
  options: readonly { key: K; name: string }[];
  onChange: (v: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md bg-wash p-0.5">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn("rounded px-2 py-1 transition-colors", value === o.key ? "bg-paper text-ink shadow-sm" : "text-muted hover:text-ink")}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
