"use client";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useRouter } from "next/navigation";
import { useReadOnly } from "@/app/components/read-only";
import { cx } from "@/lib/cx";
import { worldImageUrl, type WorldLink } from "@/lib/types";
import { moveWorldBoardCard } from "./actions";

export type BoardCard = {
  id: number;
  title: string;
  importance: number;
  thumb: number | null;
  realm: string | null;
  x: number | null;
  y: number | null;
};

export type Pos = { x: number; y: number };
/** 이 화면에서 끌어 옮긴 카드 자리 (글 id → 비율 자리) */
export type BoardMoves = Map<number, Pos>;

const CARD_W = 150;
/** 카드 높이 어림(px): 이미지가 있는 카드 / 글만 있는 카드 */
const CARD_H_PHOTO = 150;
const CARD_H_TEXT = 70;
/** 카드 가운데가 보드 가장자리에서 떨어져야 하는 거리(px). 이미지가 있는 카드 높이의 반쯤 */
const EDGE_X = CARD_W / 2 + 8;
const EDGE_Y = 90;
const MARGIN = 0.07;
/** 화면이 아주 낮아도 보드 창은 이만큼은 둔다(px) */
const MIN_VIEW_H = 200;
const noopSubscribe = () => () => {};
/** 보드 아래 안내 줄 위 여백(mt-2) */
const CAPTION_GAP = 8;
const clampPos = (v: number) => Math.min(1 - MARGIN, Math.max(MARGIN, v));

/** 글 번호로 정해지는 0~1 난수 (볼 때마다 같은 자리에서 시작하게) */
function seeded(id: number, salt: number) {
  const s = Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * 아직 옮긴 적 없는 카드의 자리를 정한다. 연결된 카드는 서로 당기고 모든 카드는 서로 밀어내서
 * 연결된 글끼리 모여 흩어진 메모보드처럼 놓인다. 이미 자리가 있는 카드는 움직이지 않는다.
 */
function layout(cards: BoardCard[], links: WorldLink[], aspect: number): Map<number, Pos> {
  const pos = new Map<number, Pos>();
  for (const c of cards)
    pos.set(c.id, c.x !== null && c.y !== null ? { x: c.x, y: c.y } : { x: clampPos(seeded(c.id, 1)), y: clampPos(seeded(c.id, 2)) });
  const free = cards.filter((c) => c.x === null || c.y === null).map((c) => c.id);
  if (free.length === 0) return pos;

  const ideal = Math.min(0.3, 0.9 / Math.sqrt(cards.length + 1));
  for (let step = 0; step < 300; step++) {
    const t = 0.05 * (1 - step / 300) + 0.002;
    const force = new Map(free.map((id) => [id, { x: 0, y: 0 }]));
    // 밀어내기 (가로는 화면 비율만큼 넓게 본다)
    for (const a of free) {
      const pa = pos.get(a)!;
      const f = force.get(a)!;
      for (const c of cards) {
        if (c.id === a) continue;
        const pb = pos.get(c.id)!;
        const dx = (pa.x - pb.x) * aspect;
        const dy = pa.y - pb.y;
        const d2 = Math.max(dx * dx + dy * dy, 1e-4);
        const k = (ideal * ideal) / d2;
        f.x += dx * k;
        f.y += dy * k;
      }
    }
    // 가운데로 살짝 당겨서 가장자리에 몰리지 않게
    for (const a of free) {
      const p = pos.get(a)!;
      const f = force.get(a)!;
      f.x += (0.5 - p.x) * aspect * 0.6;
      f.y += (0.5 - p.y) * 0.6;
    }
    // 연결끼리 당기기
    for (const { a, b } of links) {
      const pa = pos.get(a);
      const pb = pos.get(b);
      if (!pa || !pb) continue;
      const dx = (pb.x - pa.x) * aspect;
      const dy = pb.y - pa.y;
      const d = Math.max(Math.hypot(dx, dy), 1e-3);
      const k = d / ideal;
      const fa = force.get(a);
      const fb = force.get(b);
      if (fa) {
        fa.x += dx * k;
        fa.y += dy * k;
      }
      if (fb) {
        fb.x -= dx * k;
        fb.y -= dy * k;
      }
    }
    for (const id of free) {
      const f = force.get(id)!;
      const len = Math.max(Math.hypot(f.x, f.y), 1e-6);
      const move = Math.min(len, t);
      const p = pos.get(id)!;
      pos.set(id, {
        x: clampPos(p.x + ((f.x / len) * move) / aspect),
        y: clampPos(p.y + (f.y / len) * move),
      });
    }
  }
  return pos;
}

/** 카드 수에 맞춘 캔버스 크기(px). 카드가 많아질수록 넓어지고, 화면보다 크면 끌어서 옮겨 본다. */
function canvasSize(n: number) {
  const k = Math.sqrt(Math.max(1, n));
  return { w: Math.max(1000, Math.round(k * 330)), h: Math.max(560, Math.round(k * 230)) };
}

/** 안내 줄 한 줄 높이(px). 보드를 그리기 전에 창 높이를 어림할 때 쓴다. */
const CAPTION_H = 17;

/**
 * 보드 창 높이(px): 페이지를 맨 위로 올린 상태에서 보드와 아래 안내 줄이 화면 안에 다 들어오는 만큼.
 * el 은 보드 창이 놓이는(또는 놓일) 자리의 요소. below 는 보드 아래 안내 줄이 차지하는 높이.
 */
export function boardViewHeight(el: HTMLElement, cardCount: number, below = CAPTION_H + CAPTION_GAP) {
  // 페이지를 스크롤하는 틀(PageShell 의 main). 없으면 브라우저 창.
  const scroller = el.closest("main") ?? document.documentElement;
  const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
  const padBottom = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
  const canvasH = canvasSize(cardCount).h;
  return Math.round(Math.max(MIN_VIEW_H, Math.min(canvasH, scroller.clientHeight - top - padBottom - below)));
}

/** 처음 열 때 보드 창이 보여 주는 자리(캔버스 px): 자동 배치된 카드들의 가운데가 창 가운데 오게 */
function openingScroll(cards: BoardCard[], auto: Map<number, Pos>, W: number, H: number, vw: number, vh: number) {
  if (cards.length === 0) return { left: 0, top: 0 };
  const mx = cards.reduce((sum, c) => sum + (auto.get(c.id)?.x ?? 0.5), 0) / cards.length;
  const my = cards.reduce((sum, c) => sum + (auto.get(c.id)?.y ?? 0.5), 0) / cards.length;
  const clamp = (v: number, max: number) => Math.min(Math.max(0, max), Math.max(0, v));
  return { left: clamp(mx * W - vw / 2, W - vw), top: clamp(my * H - vh / 2, H - vh) };
}

/** 카드 가운데 자리(캔버스 px). 카드가 보드 밖으로 잘리지 않게 가장자리 안쪽으로 붙인다. */
const centerPx = (p: Pos, W: number, H: number) => ({
  left: Math.min(W - EDGE_X, Math.max(EDGE_X, p.x * W)),
  top: Math.min(H - EDGE_Y, Math.max(EDGE_Y, p.y * H)),
});

/**
 * 보기를 바꿔 보드를 열 때 창 밖에 반 넘게 걸칠 카드들. 보드를 그리기 전에 같은 계산으로 미리 알아내서,
 * 그 카드들은 창 밖으로 날아가는 대신 흐려지며 사라지게 한다. viewport 는 열릴 보드 창의 크기(px).
 */
export function cardsOutsideOnOpen(cards: BoardCard[], links: WorldLink[], moved: BoardMoves, viewport: { w: number; h: number }) {
  const canvas = canvasSize(cards.length);
  const ids = new Set(cards.map((c) => c.id));
  const auto = layout(cards, links.filter((l) => ids.has(l.a) && ids.has(l.b)), canvas.w / canvas.h);
  const W = Math.max(canvas.w, viewport.w);
  const H = Math.max(canvas.h, viewport.h);
  const view = openingScroll(cards, auto, W, H, viewport.w, viewport.h);
  const out = new Set<number>();
  for (const c of cards) {
    const at = centerPx(moved.get(c.id) ?? auto.get(c.id)!, W, H);
    const h = c.thumb !== null ? CARD_H_PHOTO : CARD_H_TEXT;
    const card = { left: at.left - CARD_W / 2, top: at.top - h / 2, right: at.left + CARD_W / 2, bottom: at.top + h / 2 };
    const box = { left: view.left, top: view.top, right: view.left + viewport.w, bottom: view.top + viewport.h };
    if (mostlyOutside(card, box)) out.add(c.id);
  }
  return out;
}

type Box = { left: number; top: number; right: number; bottom: number };

/**
 * 카드가 창에 반 넘게 가려지는지. 이런 카드는 보기를 바꿀 때 흐려지며 사라지거나 나타난다.
 * 조금만 걸친 카드까지 흐리게 하면 화면이 작을 때 거의 모든 카드가 깜빡이므로 반을 기준으로 한다.
 */
function mostlyOutside(card: Box, box: Box) {
  const w = Math.max(0, Math.min(card.right, box.right) - Math.max(card.left, box.left));
  const h = Math.max(0, Math.min(card.bottom, box.bottom) - Math.max(card.top, box.top));
  const area = (card.right - card.left) * (card.bottom - card.top);
  return area <= 0 || (w * h) / area < 0.5;
}

/** 지금 그려진 보드에서 창 밖에 반 넘게 걸친 카드들. 보드를 떠날 때 쓴다. */
export function cardsOutsideNow(): Set<number> {
  const out = new Set<number>();
  const vp = document.querySelector<HTMLElement>("[data-board-viewport]");
  if (!vp) return out;
  const v = vp.getBoundingClientRect();
  for (const el of document.querySelectorAll<HTMLElement>("[data-board-card]")) {
    if (mostlyOutside(el.getBoundingClientRect(), v)) out.add(Number(el.dataset.boardCard));
  }
  return out;
}

/** 카드 상자에서 보드 창 밖으로 나가 잘리는 폭(px). 위·오른쪽·아래·왼쪽 */
export type Crop = { top: number; right: number; bottom: number; left: number };

/**
 * 지금 그려진 보드에서 창 경계에 걸쳐 일부가 잘려 보이는 카드와 잘린 폭.
 * 반 넘게 가려진 카드(cardsOutsideNow)는 흐려지며 사라지므로 뺀다.
 */
export function boardCropsNow(): Map<number, Crop> {
  const out = new Map<number, Crop>();
  const vp = document.querySelector<HTMLElement>("[data-board-viewport]");
  if (!vp) return out;
  // 창 테두리 안쪽(카드가 실제로 보이는 곳) 기준
  const o = vp.getBoundingClientRect();
  const v = { left: o.left + vp.clientLeft, top: o.top + vp.clientTop, right: o.left + vp.clientLeft + vp.clientWidth, bottom: o.top + vp.clientTop + vp.clientHeight };
  for (const el of document.querySelectorAll<HTMLElement>("[data-board-card]")) {
    const r = el.getBoundingClientRect();
    if (mostlyOutside(r, v)) continue;
    const crop = {
      top: Math.max(0, v.top - r.top),
      right: Math.max(0, r.right - v.right),
      bottom: Math.max(0, r.bottom - v.bottom),
      left: Math.max(0, v.left - r.left),
    };
    if (crop.top + crop.right + crop.bottom + crop.left > 0.5) out.set(Number(el.dataset.boardCard), crop);
  }
  return out;
}

/**
 * 연관성 보드: 글 카드를 흩어 놓고, 연결된 글끼리 실로 잇는다.
 * 카드를 끌어 옮기면 그 자리가 저장되어 모두에게 같게 보인다. 누르면 글로 간다.
 * 보드는 화면보다 큰 캔버스일 수 있어서 빈 곳을 끌어 화면을 옮기고, 휠로 줄여 한눈에 보거나 원래 크기(100%)로 되돌린다.
 * 카드는 처음 그릴 때부터 비율 자리(%)로 놓아서, 보기를 바꾸는 전환에서 다른 보기의 같은 카드와 짝을 지을 수 있다.
 * wrap 은 카드 하나를 감싸는 자리 (보기 전환용 ViewTransition).
 */
export function RelationBoard({
  cards,
  links,
  moved,
  setMoved,
  wrap = (_id, card) => card,
  reveal = false,
  openHeight,
}: {
  cards: BoardCard[];
  links: WorldLink[];
  /**
   * 끌어 옮긴 자리. 보기를 바꿔 보드가 다시 그려져도 남도록 부르는 쪽이 들고 있는다
   * (cards 의 x, y 는 처음 받아 온 값이라 옮긴 뒤의 자리를 모른다).
   */
  moved: BoardMoves;
  setMoved: Dispatch<SetStateAction<BoardMoves>>;
  wrap?: (id: number, card: ReactNode) => ReactNode;
  /** 보기를 바꿔 들어왔으면 보드 바탕(회색 면·점·테두리)이 서서히 드러난다 */
  reveal?: boolean;
  /**
   * 보기를 바꿔 열 때 미리 어림한 창 높이(px, boardViewHeight). 처음부터 이 높이로 그려야
   * 전환이 시작되는 순간의 카드 자리·잘림이 전환이 끝난 뒤와 같다.
   */
  openHeight?: number;
}) {
  const router = useRouter();
  // 방문자(읽기 전용)는 카드를 끌어 옮길 수 없다. 누르면 글로 가는 것과 화면 옮기기·배율은 그대로 쓴다.
  const readOnly = useReadOnly();
  const viewport = useRef<HTMLDivElement>(null);
  const sizer = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const canvas = canvasSize(cards.length);
  // 보이는 창 크기. 캔버스는 적어도 창만큼은 채운다.
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null);
  const W = Math.max(canvas.w, vp?.w ?? 0);
  const H = Math.max(canvas.h, vp?.h ?? 0);
  // 배율: 1(원래 크기)이 최대, 캔버스 전체가 창에 들어오는 만큼이 최소
  const minScale = vp ? Math.min(1, vp.w / W, vp.h / H) : 1;
  const [scale, setScale] = useState(1);
  const s = Math.max(minScale, scale);
  // 휠로 배율을 바꿀 때 커서 아래 지점이 제자리에 있도록 기억해 둔다
  const anchor = useRef<{ x: number; y: number; clientX: number; clientY: number } | null>(null);

  const ids = useMemo(() => new Set(cards.map((c) => c.id)), [cards]);
  const shownLinks = useMemo(() => links.filter((l) => ids.has(l.a) && ids.has(l.b)), [links, ids]);
  // 자동 배치는 캔버스 비율로 미리 정한다. 그래야 첫 화면부터 카드가 제자리에 있다.
  const auto = useMemo(() => layout(cards, shownLinks, canvas.w / canvas.h), [cards, shownLinks, canvas.w, canvas.h]);
  const [drag, setDrag] = useState<{ id: number; dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  // 빈 곳을 끌어 화면 옮기기
  const pan = useRef<{ sx: number; sy: number; left: number; top: number } | null>(null);
  const [panning, setPanning] = useState(false);

  const posOf = (id: number) => moved.get(id) ?? auto.get(id)!;
  // 자동 배치는 수백 번 되풀이하는 계산이라 서버와 브라우저의 소수점 차이가 커져 자리가 조금씩 어긋난다.
  // 그래서 카드와 선은 브라우저에서만 그린다(보기를 바꿔 들어올 때는 처음부터 그린다).
  const onClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const drawnCards = onClient ? cards : [];
  const drawnLinks = onClient ? shownLinks : [];

  // 보드 창 높이(px). 페이지를 맨 위로 올린 상태에서 보드와 아래 안내 줄이 화면 안에 다 들어오는 만큼. 재기 전에는 null.
  const [fitH, setFitH] = useState<number | null>(openHeight ?? null);
  const caption = useRef<HTMLParagraphElement>(null);

  // 창 크기는 그리기 전에 바로 재고, 바뀔 때마다 다시 잰다. 처음 열 때는 카드들의 가운데가 화면 가운데 오도록 옮겨 둔다.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const scroller = el.closest("main") ?? document.documentElement;
    const fit = () => boardViewHeight(el, cards.length, caption.current ? caption.current.offsetHeight + CAPTION_GAP : undefined);
    const measure = () => setVp({ w: el.clientWidth, h: el.clientHeight });
    const refit = () => setFitH(fit());

    const h0 = fit();
    setFitH(h0);
    measure();
    // 보기를 바꿔 들어올 때 미리 어림한 창 밖 카드(cardsOutsideOnOpen)와 같은 계산이다.
    const open = openingScroll(cards, auto, Math.max(canvas.w, el.clientWidth), Math.max(canvas.h, h0), el.clientWidth, h0);
    el.scrollLeft = open.left;
    el.scrollTop = open.top;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // 창 크기가 바뀌면 위쪽 필터 줄 바꿈도 달라지므로 높이를 다시 맞춘다.
    const roScroller = new ResizeObserver(refit);
    roScroller.observe(scroller);
    return () => {
      ro.disconnect();
      roScroller.disconnect();
    };
    // 처음 열 때 한 번만 가운데로 옮긴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 휠은 화면을 옮기지 않고 배율만 바꾼다 (내리면 줄이고, 올리면 100% 까지 되돌린다).
  // React 의 onWheel 은 기본 스크롤을 막을 수 없어서 직접 단다.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = sizer.current?.getBoundingClientRect();
      if (!box) return;
      setScale((prev) => {
        const cur = Math.max(minScale, prev);
        const next = Math.min(1, Math.max(minScale, cur * Math.exp(-e.deltaY * 0.0015)));
        if (next === cur) return prev;
        anchor.current = { x: (e.clientX - box.left) / cur, y: (e.clientY - box.top) / cur, clientX: e.clientX, clientY: e.clientY };
        return next;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [minScale]);

  // 배율이 바뀐 뒤, 커서 아래에 있던 지점이 다시 커서 아래 오도록 스크롤을 맞춘다.
  useLayoutEffect(() => {
    const a = anchor.current;
    const el = viewport.current;
    const box = sizer.current?.getBoundingClientRect();
    if (!a || !el || !box) return;
    anchor.current = null;
    el.scrollLeft += box.left + a.x * s - a.clientX;
    el.scrollTop += box.top + a.y * s - a.clientY;
  }, [s]);

  // 카드가 보드 밖으로 잘리지 않게 가장자리 안쪽으로 붙인다. 선과 끌기는 캔버스 px 로, 카드는 CSS clamp 로 같은 자리를 쓴다.
  const px = (p: Pos) => centerPx(p, W, H);
  const css = (p: Pos) => ({
    left: `clamp(${EDGE_X}px, ${p.x * 100}%, calc(100% - ${EDGE_X}px))`,
    top: `clamp(${EDGE_Y}px, ${p.y * 100}%, calc(100% - ${EDGE_Y}px))`,
  });

  return (
    <div>
      <div
        ref={viewport}
        data-board-viewport
        // 스크롤바는 숨긴다. 화면은 빈 곳을 끌어 옮긴다. 줄였을 때 캔버스는 창 가운데 놓인다.
        className={cx(
          "relative flex w-full overflow-auto box-soft [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          panning ? "cursor-grabbing" : "cursor-grab",
        )}
        style={{ height: fitH === null ? `min(${canvas.h}px, 70vh)` : fitH }}
      >
        {/* 줄인 크기만큼 자리를 차지하는 틀. 안의 캔버스를 배율로 줄여 그린다. */}
        <div ref={sizer} className="relative m-auto shrink-0" style={{ width: W * s, height: H * s }}>
          <div
            ref={ref}
            className="absolute top-0 left-0 origin-top-left touch-none"
            style={{ width: W, height: H, transform: s === 1 ? undefined : `scale(${s})` }}
            onPointerDown={(e) => {
              // 카드가 아닌 빈 곳을 누르면 화면 옮기기
              const el = viewport.current;
              if (e.button !== 0 || !el || (e.target as HTMLElement).closest("[data-board-card]")) return;
              pan.current = { sx: e.clientX, sy: e.clientY, left: el.scrollLeft, top: el.scrollTop };
              e.currentTarget.setPointerCapture(e.pointerId);
              setPanning(true);
            }}
            onPointerMove={(e) => {
              const pn = pan.current;
              if (pn && viewport.current) {
                viewport.current.scrollLeft = pn.left - (e.clientX - pn.sx);
                viewport.current.scrollTop = pn.top - (e.clientY - pn.sy);
                return;
              }
              if (!drag || !ref.current) return;
              if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
              // 화면에 그려진(줄어든) 크기 기준의 비율이라 배율과 상관없이 맞는다
              const r = ref.current.getBoundingClientRect();
              const p = { x: clampPos((e.clientX - drag.dx - r.left) / r.width), y: clampPos((e.clientY - drag.dy - r.top) / r.height) };
              if (readOnly) {
                // 끌었으면 놓을 때 글로 가지 않도록 표시만 하고 자리는 바꾸지 않는다
                if (!drag.moved) setDrag({ ...drag, moved: true });
                return;
              }
              setDrag({ ...drag, moved: true });
              setMoved((m) => new Map(m).set(drag.id, p));
            }}
            onPointerUp={() => {
              if (pan.current) {
                pan.current = null;
                setPanning(false);
                return;
              }
              if (!drag) return;
              const p = moved.get(drag.id);
              if (readOnly) {
                if (!drag.moved) router.push(`/world/${drag.id}`);
              } else if (drag.moved && p) {
                void moveWorldBoardCard(drag.id, p.x, p.y).then((r) => r.error && alert(r.error));
              } else {
                router.push(`/world/${drag.id}`);
              }
              setDrag(null);
            }}
            onPointerCancel={() => {
              pan.current = null;
              setPanning(false);
              setDrag(null);
            }}
          >
            {/* 보드 바탕은 따로 둔 층이라 카드와 상관없이 드러날 수 있다 */}
            <div
              aria-hidden
              className={cx(
                "absolute inset-0 bg-wash [background-image:radial-gradient(#d9d9dc_1px,transparent_1px)] [background-size:22px_22px]",
                reveal && "world-board-reveal",
              )}
            />
            {/* 실은 카드가 자리를 잡은 뒤에 그어진다 (globals.css .world-thread) */}
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
              {drawnLinks.map(({ a, b }) => {
                const ca = px(posOf(a));
                const cb = px(posOf(b));
                return (
                  <line
                    key={`${a}-${b}`}
                    x1={ca.left}
                    y1={ca.top}
                    x2={cb.left}
                    y2={cb.top}
                    pathLength={1}
                    className="world-thread"
                    stroke="var(--color-ink-soft)"
                    strokeWidth={1.5}
                  />
                );
              })}
            </svg>
            {/* 연결 키워드: 선 가운데에, 선이 다 그어진 뒤 나타난다 (globals.css .world-thread-label) */}
            {drawnLinks.map(({ a, b, label }) => {
              if (!label) return null;
              const ca = px(posOf(a));
              const cb = px(posOf(b));
              return (
                <span
                  key={`label-${a}-${b}`}
                  // 카드 위에 올려서 카드가 가까워도 가려지지 않게 한다 (끌고 있는 카드는 그보다 위)
                  className="world-thread-label pointer-events-none absolute z-[15] -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper px-1.5 py-0.5 text-[10px] shadow-sm whitespace-nowrap text-ink-soft"
                  style={{ left: (ca.left + cb.left) / 2, top: (ca.top + cb.top) / 2 }}
                >
                  {label}
                </span>
              );
            })}
            {drawnCards.map((c) => {
              const p = posOf(c.id);
              const dragging = !readOnly && drag?.id === c.id && drag.moved;
              return (
                <Fragment key={c.id}>
                  {wrap(
                    c.id,
                    <div
                      data-board-card={c.id}
                      role="link"
                      tabIndex={0}
                      aria-label={c.title}
                      onKeyDown={(e) => e.key === "Enter" && router.push(`/world/${c.id}`)}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || !ref.current) return;
                        const r = ref.current.getBoundingClientRect();
                        const at = px(p);
                        ref.current.setPointerCapture(e.pointerId);
                        // 캔버스 px 자리를 화면 배율로 옮겨서, 잡은 자리 그대로 끌려오게 한다
                        setDrag({
                          id: c.id,
                          dx: e.clientX - (r.left + at.left * s),
                          dy: e.clientY - (r.top + at.top * s),
                          sx: e.clientX,
                          sy: e.clientY,
                          moved: false,
                        });
                      }}
                      style={{ ...css(p), width: CARD_W }}
                      className={cx(
                        "absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer box-soft box-soft-hover bg-paper p-2 select-none",
                        dragging ? "z-20 cursor-grabbing shadow-[0_6px_18px_rgba(0,0,0,0.15)]" : "z-10 shadow-[0_1px_3px_rgba(0,0,0,0.08)]",
                      )}
                    >
                      {c.thumb !== null && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={worldImageUrl(c.thumb, 160)} alt="" draggable={false} className="mb-1.5 h-20 w-full bg-wash object-cover" />
                      )}
                      <p className="line-clamp-2 text-xs leading-snug font-medium">{c.title}</p>
                      <p className="mt-1 truncate text-[10px] text-muted tabular-nums">
                        중요도 {c.importance}
                        {c.realm && ` · ${c.realm}`}
                      </p>
                    </div>,
                  )}
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
      <p ref={caption} className="mt-2 text-[11px] text-muted tabular-nums">
        빈 곳을 끌어 화면을 옮기고, 휠을 내리면 줄여서 한눈에 보고 올리면 원래 크기로 돌아옵니다.
        {!readOnly && " 카드를 끌면 자리가 저장됩니다."}
        {s < 1 && ` · ${Math.round(s * 100)}%`}
      </p>
    </div>
  );
}
