"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignEndHorizontal,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  ImagePlus,
  Move,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { BlockCard, blockImageUrl, cellStyle, type MainContent } from "@/app/(main)/home/block-card";
import { Button } from "@/app/components/button";
import { Spinner } from "@/app/components/spinner";
import { FieldHint, FieldLabel } from "@/app/components/field";
import { Input } from "@/components/ui/input";
import {
  addBlock,
  DEFAULT_ALIGN,
  DEFAULT_FRAME,
  DEFAULT_SIZE,
  HOME_BLOCK_BODY_MAX,
  HOME_BLOCK_TITLE_MAX,
  HOME_ALIGNS,
  HOME_BLOCK_TYPES,
  HOME_BLOCKS_MAX,
  HOME_CAPTION_MAX,
  HOME_GAP_PX,
  HOME_GRID_COLS_MAX,
  HOME_GRID_COLS_MIN,
  HOME_GRID_ROWS_MAX,
  HOME_GRID_Y_MAX,
  HOME_LINK_LABEL_MAX,
  HOME_LINKS_MAX,
  HOME_VALIGNS,
  moveBlock,
  type HomeBlock,
  type HomeBlockType,
} from "@/lib/home-design";
import { cn } from "@/lib/utils";

/** 편집 그리드의 한 줄 높이. 홈(140px)보다 낮춰 한눈에 보이게 한다. 칸·줄 수는 홈과 같다. */
const EDIT_ROW_PX = 96;
/** 편집 그리드는 화면 폭과 상관없이 늘 4칸, 카드는 x·y 자리에 */
const EDIT_GRID = "grid [&>*]:[grid-column:var(--x)/span_var(--w)] [&>*]:[grid-row:var(--y)/span_var(--h)]";

const newId = () => Math.random().toString(36).slice(2, 10);
function blankBlock(type: HomeBlockType): HomeBlock {
  const id = newId();
  // 자리(x·y)는 addBlock 이 빈자리로 정한다
  const size = { ...DEFAULT_SIZE[type], ...DEFAULT_ALIGN[type], ...DEFAULT_FRAME, x: 1, y: 1 };
  switch (type) {
    case "main":
      return { id: "main", type, ...size };
    case "text":
      return { id, type, ...size, title: "", body: "" };
    case "links":
      return { id, type, ...size, title: "", links: [{ label: "", url: "" }] };
    case "image":
      return { id, type, ...size, imageV: null, caption: "" };
    case "imageText":
      return { id, type, ...size, imageV: null, title: "", body: "" };
  }
}

/** 끌기: 시작할 때의 카드 목록(origin)에서 매번 다시 계산해, 밀려났던 카드가 포인터가 지나가면 제자리로 돌아오게 한다 */
type Drag =
  /** off: 잡은 곳이 카드 왼쪽 위 칸에서 몇 칸·줄 떨어졌는지 */
  | { kind: "move"; id: string; x: number; y: number; moved: boolean; origin: HomeBlock[]; offX: number; offY: number }
  | { kind: "resize"; id: string; x: number; y: number; w: number; h: number; origin: HomeBlock[] };

/** 포인터 아래의 칸(1~)과 줄(1~) */
function cellAt(grid: HTMLElement, clientX: number, clientY: number, cols: number) {
  const rect = grid.getBoundingClientRect();
  const cs = getComputedStyle(grid);
  const padL = parseFloat(cs.paddingLeft);
  const padT = parseFloat(cs.paddingTop);
  const colW = (grid.clientWidth - padL - parseFloat(cs.paddingRight) - HOME_GAP_PX * (cols - 1)) / cols;
  return {
    col: Math.floor((clientX - rect.left - padL) / (colW + HOME_GAP_PX)) + 1,
    row: Math.floor((clientY - rect.top - padT) / (EDIT_ROW_PX + HOME_GAP_PX)) + 1,
    colW,
  };
}

const layoutKey = (list: HomeBlock[]) => list.map((b) => `${b.id}:${b.x},${b.y},${b.w},${b.h}`).join(" ");

/**
 * 홈 카드 그리드 편집 (배포용): 카드를 끌어서 옮기고, 오른쪽 아래 손잡이를 끌어 폭(칸)·높이(줄)를 바꾼다.
 * 카드를 누르면 아래에 내용 편집칸이 열린다. 마우스·터치 모두 pointer 이벤트로.
 */
export function HomeGridEditor({
  blocks,
  cols,
  main,
  onChange,
  onColsChange,
  onUpload,
  pending,
}: {
  blocks: HomeBlock[];
  /** 데스크톱 칸 수 */
  cols: number;
  /** 칸 수 바꾸기 (카드 폭·자리는 부르는 쪽이 resizeGrid 로 맞춘다) */
  onColsChange: (cols: number) => void;
  /** 메인 카드 미리보기 내용 */
  main: MainContent;
  onChange: (blocks: HomeBlock[]) => void;
  /** 카드 이미지 올리기. 올린 시각(버전)을 돌려준다. */
  onUpload: (blockId: string, file: File) => Promise<number | null>;
  pending: boolean;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // 끄는 동안 최신 카드 목록을 이펙트 안에서 읽는다
  const latest = useRef(blocks);
  const change = useRef(onChange);
  const colsRef = useRef(cols);
  useLayoutEffect(() => {
    latest.current = blocks;
    change.current = onChange;
    colsRef.current = cols;
  });

  const patch = (id: string, p: Partial<HomeBlock>) =>
    onChange(blocks.map((b) => (b.id === id ? ({ ...b, ...p } as HomeBlock) : b)));
  /** 자리·크기 바꾸기: 겹치는 카드는 아래로 밀린다 */
  const place = (id: string, r: Partial<Pick<HomeBlock, "x" | "y" | "w" | "h">>) => onChange(moveBlock(blocks, id, r, cols));

  useEffect(() => {
    if (!drag) return;
    const grid = gridRef.current;
    const onMove = (e: PointerEvent) => {
      if (!grid) return;
      const list = latest.current;
      const cols = colsRef.current;
      const { col, row, colW } = cellAt(grid, e.clientX, e.clientY, cols);
      const cur = drag.origin.find((b) => b.id === drag.id);
      if (!cur) return;
      let next: HomeBlock[];
      if (drag.kind === "move") {
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        if (!drag.moved) setDrag({ ...drag, moved: true });
        // 잡은 칸이 포인터 아래 칸에 오도록 왼쪽 위 칸을 정한다
        const y = Math.min(HOME_GRID_Y_MAX - cur.h + 1, Math.max(1, row - drag.offY));
        next = moveBlock(drag.origin, drag.id, { x: col - drag.offX, y }, cols);
      } else {
        // 칸 너비·줄 높이 단위로 반올림해 폭·높이를 정한다 (오른쪽 끝을 넘지 않게)
        const w = Math.min(cols - cur.x + 1, Math.max(1, drag.w + Math.round((e.clientX - drag.x) / (colW + HOME_GAP_PX))));
        const h = Math.min(HOME_GRID_ROWS_MAX, Math.max(1, drag.h + Math.round((e.clientY - drag.y) / (EDIT_ROW_PX + HOME_GAP_PX))));
        next = moveBlock(drag.origin, drag.id, { w, h }, cols);
      }
      if (layoutKey(next) !== layoutKey(list)) change.current(next);
    };
    const onUp = () => {
      // 거의 움직이지 않고 뗐으면 누른 것으로 보고 고른다
      if (drag.kind === "move" && !drag.moved) setSelected((s) => (s === drag.id ? null : drag.id));
      setDrag(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [drag]);

  const current = blocks.find((b) => b.id === selected) ?? null;
  // 맨 아래에 빈 줄 하나를 더 둬서 그 아래로도 옮길 수 있게
  const rows = Math.min(HOME_GRID_Y_MAX, Math.max(0, ...blocks.map((b) => b.y + b.h - 1)) + 1);

  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FieldLabel>카드</FieldLabel>
        <div role="group" aria-label="그리드 칸 수" className="flex items-center gap-2 text-xs text-muted">
          칸 수
          <div className="flex rounded-md bg-wash p-0.5">
            {Array.from({ length: HOME_GRID_COLS_MAX - HOME_GRID_COLS_MIN + 1 }, (_, i) => HOME_GRID_COLS_MIN + i).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={cols === n}
                onClick={() => onColsChange(n)}
                className={cn(
                  "h-7 min-w-8 rounded px-2 tabular-nums transition-colors",
                  cols === n ? "bg-paper text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>
      <FieldHint>
        홈의 카드 배치입니다. 카드를 끌어 원하는 칸에 놓으면 그 자리에 그대로 보입니다(빈칸도 남습니다). 겹치는 카드는 아래로
        밀립니다. 오른쪽 아래 손잡이를 끌어 폭·높이를 바꾸고, 카드를 누르면 아래에서 내용을 고칩니다. 카드에 초점을 두고 방향키로도
        한 칸씩 옮길 수 있습니다. (홈에서는 한 줄이 이보다 조금 더 높게 보입니다. 휴대폰에서는 2칸으로 줄여 위에서부터 차례로
        채웁니다. 칸 수를 줄이면 넘치는 카드는 폭이 줄거나 빈자리로 옮겨집니다.)
      </FieldHint>

      <div
        ref={gridRef}
        className={cn("mt-3 rounded-2xl bg-wash/60 p-3", EDIT_GRID, drag && "select-none")}
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, ${EDIT_ROW_PX}px)`,
          gap: `${HOME_GAP_PX}px`,
        }}
      >
        {/* 빈칸 안내선 (카드보다 먼저 그려 카드 밑에 깔린다) */}
        {Array.from({ length: rows * cols }, (_, i) => (
          <div
            key={`cell-${i}`}
            aria-hidden
            style={cellStyle({ x: (i % cols) + 1, y: Math.floor(i / cols) + 1, w: 1, h: 1 })}
            className="pointer-events-none rounded-2xl border border-dashed border-line-soft"
          />
        ))}
        {blocks.map((b) => (
          <div
            key={b.id}
            data-cell={b.id}
            style={cellStyle(b)}
            className={cn(
              "group relative min-w-0 rounded-2xl transition-shadow",
              selected === b.id && "ring-2 ring-ink",
              drag?.id === b.id && "z-10 opacity-80 shadow-xl",
            )}
          >
            {/* 미리보기 (안의 링크·이미지는 누르지 않게) */}
            <div className="pointer-events-none h-full">
              <BlockCard block={b} main={main} />
            </div>
            {/* 카드 전체가 끌기 손잡이 */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                const at = gridRef.current && cellAt(gridRef.current, e.clientX, e.clientY, cols);
                setDrag({
                  kind: "move",
                  id: b.id,
                  x: e.clientX,
                  y: e.clientY,
                  moved: false,
                  origin: blocks,
                  offX: at ? Math.min(b.w - 1, Math.max(0, at.col - b.x)) : 0,
                  offY: at ? Math.min(b.h - 1, Math.max(0, at.row - b.y)) : 0,
                });
              }}
              onKeyDown={(e) => {
                const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
                if (!d) return;
                e.preventDefault();
                place(b.id, { x: b.x + d[0], y: Math.min(HOME_GRID_Y_MAX - b.h + 1, Math.max(1, b.y + d[1])) });
              }}
              onClick={(e) => {
                // 키보드(Enter·Space)로 누르면 고른다. 마우스·터치는 pointerup 에서 처리한다.
                if (e.detail === 0) setSelected((s) => (s === b.id ? null : b.id));
              }}
              aria-label={`${HOME_BLOCK_TYPES.find((t) => t.key === b.type)?.name} 카드, ${b.x}번째 칸 ${b.y}번째 줄 (끌거나 방향키로 옮기기, 눌러서 고르기)`}
              className={cn("absolute inset-0 touch-none rounded-2xl", drag?.id === b.id ? "cursor-grabbing" : "cursor-grab")}
            />
            <span className="pointer-events-none absolute top-2 left-2 flex items-center gap-1 rounded-full bg-paper/90 px-2 py-0.5 text-[10.5px] text-ink-soft opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
              <Move aria-hidden className="size-3" />
              {b.x},{b.y} · {b.w}×{b.h}
            </span>
            {b.type !== "main" && (
            <button
              type="button"
              onClick={() => {
                onChange(blocks.filter((x) => x.id !== b.id));
                if (selected === b.id) setSelected(null);
              }}
              aria-label="카드 지우기"
              title="카드 지우기"
              className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-paper/90 text-muted opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
            >
              <Trash2 aria-hidden className="size-3.5" />
            </button>
            )}
            {/* 크기 손잡이 */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDrag({ kind: "resize", id: b.id, x: e.clientX, y: e.clientY, w: b.w, h: b.h, origin: blocks });
              }}
              aria-label="끌어서 크기 바꾸기"
              title="끌어서 크기 바꾸기"
              className="absolute right-1 bottom-1 flex size-6 cursor-nwse-resize touch-none items-end justify-end rounded-br-xl p-1"
            >
              <span aria-hidden className="block size-3 rounded-br-md border-r-2 border-b-2 border-ink/50" />
            </button>
          </div>
        ))}
      </div>

      {blocks.length < HOME_BLOCKS_MAX && (
        <div className="mt-3 flex flex-wrap gap-2">
          {HOME_BLOCK_TYPES.filter((t) => t.key !== "main").map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                const b = blankBlock(t.key);
                onChange(addBlock(blocks, b, cols));
                setSelected(b.id);
              }}
              title={t.desc}
              className="chip flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <Plus aria-hidden className="size-3" />
              {t.name}
            </button>
          ))}
        </div>
      )}

      {current && (
        <div className="box-soft mt-4 rounded-2xl bg-paper p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="rounded-full bg-wash px-2.5 py-0.5 text-xs text-ink-soft">
              {HOME_BLOCK_TYPES.find((t) => t.key === current.type)?.name} 카드
            </span>
            <div className="flex items-center gap-2 text-xs text-muted">
              {/* 끌기 대신 숫자로도 고를 수 있게 */}
              <label className="flex items-center gap-1">
                폭
                <select
                  value={current.w}
                  onChange={(e) => place(current.id, { w: Number(e.target.value) })}
                  className="h-8 cursor-pointer rounded-md bg-wash px-2 text-sm text-ink"
                >
                  {Array.from({ length: cols }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}칸
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                높이
                <select
                  value={current.h}
                  onChange={(e) => place(current.id, { h: Number(e.target.value) })}
                  className="h-8 cursor-pointer rounded-md bg-wash px-2 text-sm text-ink"
                >
                  {Array.from({ length: HOME_GRID_ROWS_MAX }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}줄
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="편집 닫기"
                className="flex size-8 items-center justify-center rounded-full hover:bg-wash hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          {/* 정렬 */}
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
            <AlignPicker
              label="가로 정렬"
              value={current.align}
              options={HOME_ALIGNS.map((a) => ({ ...a, icon: ALIGN_ICONS[a.key] }))}
              onChange={(align) => patch(current.id, { align })}
            />
            <AlignPicker
              label={current.type === "image" ? "설명 위치" : "세로 정렬"}
              value={current.valign}
              options={HOME_VALIGNS.map((a) => ({ ...a, icon: VALIGN_ICONS[a.key] }))}
              onChange={(valign) => patch(current.id, { valign })}
            />
            <FrameToggle label="테두리" checked={current.border} onChange={(border) => patch(current.id, { border })} />
            <FrameToggle label="그림자" checked={current.shadow} onChange={(shadow) => patch(current.id, { shadow })} />
          </div>
          <BlockFields
            block={current}
            pending={pending}
            onChange={(p) => patch(current.id, p)}
            onUpload={async (file) => {
              const v = await onUpload(current.id, file);
              if (v) patch(current.id, { imageV: v } as Partial<HomeBlock>);
            }}
          />
        </div>
      )}
    </div>
  );
}

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight };
const VALIGN_ICONS = { top: AlignStartHorizontal, center: AlignCenterHorizontal, bottom: AlignEndHorizontal };

/** 정렬 고르기: 아이콘 버튼 세 개 */
function AlignPicker<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K;
  options: readonly { key: K; name: string; icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }> }[];
  onChange: (v: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5">
      {label}
      <div className="flex rounded-md bg-wash p-0.5">
        {options.map(({ key, name, icon: Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={value === key}
            onClick={() => onChange(key)}
            title={name}
            aria-label={name}
            className={cn(
              "flex size-7 items-center justify-center rounded transition-colors",
              value === key ? "bg-paper text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            <Icon aria-hidden className="size-3.5" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** 카드 틀(테두리·그림자) 켜기/끄기 */
function FrameToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-ink size-3.5" />
      {label}
    </label>
  );
}

const textarea = "field w-full resize-y leading-relaxed";

/** 고른 카드의 내용 편집칸 */
function BlockFields({
  block,
  pending,
  onChange,
  onUpload,
}: {
  block: HomeBlock;
  pending: boolean;
  onChange: (p: Partial<HomeBlock>) => void;
  onUpload: (file: File) => Promise<void>;
}) {
  const image = (block.type === "image" || block.type === "imageText") && (
    <ImageField src={blockImageUrl(block)} pending={pending} onPick={onUpload} />
  );
  switch (block.type) {
    case "main":
      return (
        <p className="text-xs leading-relaxed text-muted">
          메인 카드는 하나만 있고 지울 수 없습니다. 대제목·문구·시작일은 위의 Site 에서, 대표 이미지는 이 칸 위의 대표 이미지에서,
          모양은 레이아웃에서 고릅니다. 여기서는 자리·크기·정렬만 정합니다.
        </p>
      );
    case "text":
      return (
        <div className="flex flex-col gap-2">
          <Input
            value={block.title}
            onChange={(e) => onChange({ title: e.target.value })}
            maxLength={HOME_BLOCK_TITLE_MAX}
            placeholder="제목 (선택)"
            className="h-9"
          />
          <textarea
            value={block.body}
            onChange={(e) => onChange({ body: e.target.value })}
            maxLength={HOME_BLOCK_BODY_MAX}
            rows={4}
            placeholder="내용"
            className={textarea}
          />
        </div>
      );
    case "image":
      return (
        <div className="flex flex-col gap-3">
          {image}
          <Input
            value={block.caption}
            onChange={(e) => onChange({ caption: e.target.value })}
            maxLength={HOME_CAPTION_MAX}
            placeholder="이미지 위에 보일 한 줄 설명 (선택)"
            className="h-9"
          />
        </div>
      );
    case "imageText":
      return (
        <div className="flex flex-col gap-3">
          {image}
          <Input
            value={block.title}
            onChange={(e) => onChange({ title: e.target.value })}
            maxLength={HOME_BLOCK_TITLE_MAX}
            placeholder="제목 (선택)"
            className="h-9"
          />
          <textarea
            value={block.body}
            onChange={(e) => onChange({ body: e.target.value })}
            maxLength={HOME_BLOCK_BODY_MAX}
            rows={3}
            placeholder="내용"
            className={textarea}
          />
        </div>
      );
    case "links":
      return (
        <div className="flex flex-col gap-2">
          <Input
            value={block.title}
            onChange={(e) => onChange({ title: e.target.value })}
            maxLength={HOME_BLOCK_TITLE_MAX}
            placeholder="제목 (선택)"
            className="h-9"
          />
          {block.links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={l.label}
                onChange={(e) => onChange({ links: block.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                maxLength={HOME_LINK_LABEL_MAX}
                placeholder="버튼 이름"
                className="h-9 w-36 shrink-0"
              />
              <Input
                value={l.url}
                onChange={(e) => onChange({ links: block.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })}
                placeholder="https://"
                inputMode="url"
                className="h-9 min-w-0 flex-1"
              />
              <button
                type="button"
                onClick={() => onChange({ links: block.links.filter((_, j) => j !== i) })}
                aria-label="링크 빼기"
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-wash hover:text-danger"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          ))}
          {block.links.length < HOME_LINKS_MAX && (
            <button
              type="button"
              onClick={() => onChange({ links: [...block.links, { label: "", url: "" }] })}
              className="chip flex w-fit items-center gap-1 px-3 py-1 text-xs"
            >
              <Plus aria-hidden className="size-3" />
              링크 더하기
            </button>
          )}
          <FieldHint>http:// 나 https:// 로 시작하는 주소만 저장됩니다.</FieldHint>
        </div>
      );
  }
}

function ImageField({ src, pending, onPick }: { src: string | null; pending: boolean; onPick: (f: File) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const busy = pending || uploading;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="relative flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-wash/70 text-muted transition-colors hover:bg-wash"
        aria-label={src ? "카드 이미지 바꾸기" : "카드 이미지 올리기"}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="size-full object-cover" />
        ) : (
          <ImagePlus aria-hidden className="size-5" />
        )}
        {uploading && (
          <span className="absolute inset-0 flex items-center justify-center bg-paper/60">
            <Spinner className="size-5" />
          </span>
        )}
      </button>
      <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
        {uploading ? "올리는 중…" : src ? "이미지 바꾸기" : "이미지 올리기"}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setUploading(true);
          void onPick(f).finally(() => setUploading(false));
        }}
      />
    </div>
  );
}
