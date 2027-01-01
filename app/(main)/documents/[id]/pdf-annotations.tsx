"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { animate } from "animejs";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { formatDateTime, formatShort } from "@/lib/time";
import { DOCUMENT_MEMO_MAX_LENGTH, type DocumentAnnotations, type DocumentMemo, type MemoThread } from "@/lib/types";
import { EmojiText } from "@/app/components/emoji-text";
import { useReadOnly } from "@/app/components/read-only";

/** 메모(또는 메모 댓글) 아래에 반응 줄을 그린다 */
type RenderReactions = (kind: "memo" | "memoComment", id: number) => ReactNode;

/** 메모 말풍선이 가리키는 대상: 저장된 메모 id, 또는 새로 찍은 자리("draft") */
export type MemoTarget = number | "draft";
export type Draft = { page: number; x: number; y: number };

type Anno = {
  meId: number;
  bookmarks: Set<number>;
  /** 쪽마다 메모, 읽는 순서(위→아래, 왼→오른) */
  memosByPage: Map<number, DocumentMemo[]>;
  /** 메모 가리기 모드 */
  hidden: boolean;
  /** 메모 달기 모드: 쪽을 누르면 그 자리에 새 메모를 연다 */
  placing: boolean;
  active: MemoTarget | null;
  draft: Draft | null;
  open: (id: number | null) => void;
  place: (draft: Draft) => void;
  /** 내 메모를 끌어 옮긴 자리 저장 */
  move: (id: number, x: number, y: number) => void;
  toggleBookmark: (page: number) => void;
};

const AnnoContext = createContext<Anno | null>(null);
export const AnnoProvider = AnnoContext.Provider;
const useAnno = () => useContext(AnnoContext)!;

export function groupMemos(memos: DocumentMemo[]) {
  const map = new Map<number, DocumentMemo[]>();
  for (const m of memos) {
    const list = map.get(m.page);
    if (list) list.push(m);
    else map.set(m.page, [m]);
  }
  return map;
}

/** 핀을 끄는 동안 말풍선이 따라오게 알리는 이벤트 */
const PIN_MOVE_EVENT = "pdf-memo-pin-move";

export const anchorSelector = (target: MemoTarget) => `[data-memo-anchor="${target}"]`;

/** 바뀐 뒤의 전체 목록을 돌려주는 API 호출. 실패하면 알리고 null */
export async function annotationRequest(
  url: string,
  method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<(DocumentAnnotations & { id?: number }) | null> {
  // GET/DELETE 말고는 JSON 요청만 받는다 (lib/http.ts assertSameOrigin). 보낼 내용이 없어도 {} 를 보낸다.
  const payload = method === "GET" || method === "DELETE" ? undefined : JSON.stringify(body ?? {});
  try {
    const res = await fetch(url, {
      method,
      cache: "no-store",
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "실패했습니다.");
    return data;
  } catch (e) {
    alert((e as Error).message);
    return null;
  }
}

/**
 * 한 쪽 위에 얹는 층: 책갈피 리본, 메모 핀, 메모 달기 모드의 클릭 영역.
 * PageBox 의 overflow-hidden 바깥(형제)에 두어 리본·핀이 가장자리에서 잘리지 않는다.
 */
export function PageOverlay({ page }: { page: number }) {
  const a = useAnno();
  const memos = a.memosByPage.get(page) ?? [];
  const marked = a.bookmarks.has(page);
  const showMemos = !a.hidden;
  const readOnly = useReadOnly();

  return (
    <>
      {showMemos && a.placing && (
        <div
          className="absolute inset-0 z-[3] cursor-crosshair"
          onPointerDown={(e) => e.stopPropagation()} // 옮기기 모드의 끌기와 겹치지 않게
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            a.place({ page, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
          }}
        />
      )}
      {showMemos && (
        <div className="pointer-events-none absolute inset-0 z-[4]">
          {memos.map((m, i) => (
            <Pin
              key={m.id}
              target={m.id}
              x={m.x}
              y={m.y}
              label={String(i + 1)}
              active={a.active === m.id}
              onOpen={() => a.open(a.active === m.id ? null : m.id)}
              onDrop={m.authorId === a.meId ? (x, y) => a.move(m.id, x, y) : undefined}
            />
          ))}
          {a.draft?.page === page && (
            <Pin target="draft" x={a.draft.x} y={a.draft.y} label="+" active onDrop={(x, y) => a.place({ page, x, y })} />
          )}
        </div>
      )}
      {readOnly ? (
        // 방문자는 꽂힌 책갈피를 보기만 한다
        marked && (
          <span aria-label={`${page}쪽 책갈피`} className="absolute -top-px right-3 z-[5] px-1 pt-0 pb-1 text-ink">
            <RibbonGlyph filled />
          </span>
        )
      ) : (
        <button
          onClick={() => a.toggleBookmark(page)}
          aria-pressed={marked}
          aria-label={marked ? `${page}쪽 책갈피 빼기` : `${page}쪽에 책갈피 꽂기`}
          title={marked ? "책갈피 빼기" : "책갈피 꽂기"}
          className={`absolute -top-px right-3 z-[5] px-1 pt-0 pb-1 transition-opacity ${
            marked ? "text-ink" : "text-muted opacity-0 group-hover/page:opacity-70 hover:opacity-100! focus-visible:opacity-100"
          }`}
        >
          <RibbonGlyph filled={marked} />
        </button>
      )}
    </>
  );
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
// 이만큼 움직여야 끌기로 본다. 그보다 작으면 그냥 누르기(말풍선 열기)다.
const DRAG_THRESHOLD = 4;

/**
 * freeY 로 끌어 놓은 자리(from 상자 기준 세로 비율, 0~1 밖일 수 있다)를 실제로 놓인 줄과 그 안의 비율로 바꾼다.
 * 줄 사이 빈틈이나 맨 위·맨 아래 바깥에 놓으면 가장 가까운 줄에 붙는다.
 */
export function dropOnRow(rows: Iterable<HTMLElement>, from: HTMLElement, y: number) {
  const box = from.getBoundingClientRect();
  const top = box.top + y * box.height;
  const distance = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.max(r.top - top, top - r.bottom, 0);
  };
  let row = from;
  for (const el of rows) if (distance(el) < distance(row)) row = el;
  const r = row.getBoundingClientRect();
  return { row, y: clamp01((top - r.top) / r.height) };
}

/**
 * 메모 핀. 부모 상자 안의 비율 자리(x, y)에 꽂힌다. (PDF 쪽, 아카이브 게시물에서 같이 쓴다)
 * onDrop 이 있으면(내 메모, 새로 찍은 자리) 끌어서 같은 상자 안의 다른 자리로 옮길 수 있다.
 * 끄는 동안은 핀만 따로 움직이고, 놓을 때 한 번 저장한다.
 */
export function Pin({
  target,
  x,
  y,
  label,
  active,
  freeY = false,
  onOpen,
  onDrop,
}: {
  target: MemoTarget;
  x: number;
  y: number;
  label: string;
  active: boolean;
  /** 세로로는 상자 밖까지 끌 수 있다. 이때 onDrop 의 y 는 0~1 을 벗어난다 (다른 줄·말풍선으로 옮기기. dropOnRow 로 바꿔 쓴다) */
  freeY?: boolean;
  /** 저장된 메모 핀을 눌렀을 때 */
  onOpen?: () => void;
  onDrop?: (x: number, y: number) => void;
}) {
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  // 누른 곳과 핀 끝(찍힌 자리) 사이 거리를 기억해서, 잡은 자리 그대로 끌려오게 한다.
  const start = useRef<{ px: number; py: number; dx: number; dy: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const movable = !!onDrop;
  const pos = dragPos ?? { x, y };

  useEffect(() => {
    if (dragPos) window.dispatchEvent(new Event(PIN_MOVE_EVENT));
  }, [dragPos]);

  const end = () => {
    start.current = null;
    setDragPos(null);
  };

  return (
    <button
      data-memo-anchor={target}
      onPointerDown={(e) => {
        e.stopPropagation(); // 옮기기 모드의 화면 끌기·메모 달기 모드의 자리 찍기와 겹치지 않게
        if (!movable || e.button !== 0) return;
        const box = e.currentTarget.parentElement!.getBoundingClientRect();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = {
          px: e.clientX,
          py: e.clientY,
          dx: e.clientX - (box.left + x * box.width),
          dy: e.clientY - (box.top + y * box.height),
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        if (!s.moved && Math.hypot(e.clientX - s.px, e.clientY - s.py) < DRAG_THRESHOLD) return;
        s.moved = true;
        const box = e.currentTarget.parentElement!.getBoundingClientRect();
        const y = (e.clientY - s.dy - box.top) / box.height;
        setDragPos({ x: clamp01((e.clientX - s.dx - box.left) / box.width), y: freeY ? y : clamp01(y) });
      }}
      onPointerUp={() => {
        if (start.current?.moved && dragPos) {
          justDragged.current = true;
          onDrop?.(dragPos.x, dragPos.y);
        }
        end();
      }}
      onPointerCancel={end}
      onClick={(e) => {
        e.stopPropagation();
        if (justDragged.current) {
          justDragged.current = false; // 끌기를 마친 뒤 따라오는 click 은 무시
          return;
        }
        onOpen?.();
      }}
      aria-label={target === "draft" ? "새 메모 자리" : `메모 ${label}`}
      title={movable ? "누르면 열기, 끌면 옮기기" : undefined}
      // 핀 끝(왼쪽 아래 모서리)이 찍은 자리에 오도록
      className={`pointer-events-auto absolute flex h-5 min-w-5 -translate-y-full items-center justify-center rounded-[10px_10px_10px_0] px-1 text-[10px] font-semibold tabular-nums shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform ${
        active ? "bg-ink text-paper ring-2 ring-paper" : "bg-[#f4d35e] text-ink"
      } ${movable ? `touch-none ${dragPos ? "z-10 scale-110 cursor-grabbing" : "cursor-grab hover:scale-110"}` : "hover:scale-110"}`}
      style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
    >
      {label}
    </button>
  );
}

/**
 * 핀 옆에 뜨는 메모 말풍선. 뷰어의 스크롤 영역에 잘리지 않도록 body 에 fixed 로 띄우고,
 * 스크롤·크기 변화마다 핀 자리를 다시 따라간다. 핀이 화면 밖으로 나가면 숨긴다.
 */
export function MemoPopover({
  target,
  memo,
  number,
  location,
  meId,
  busy,
  onClose,
  onSave,
  onDelete,
  onComment,
  onDeleteComment,
  renderReactions,
}: {
  target: MemoTarget;
  memo: MemoThread | null;
  number: number | null;
  /** 머리줄에 보이는 메모 자리 (예: "3쪽") */
  location: string;
  meId: number;
  busy: boolean;
  onClose: () => void;
  onSave: (body: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onComment: (body: string) => Promise<boolean>;
  onDeleteComment: (commentId: number) => Promise<boolean>;
  /** 메모·댓글 아래에 붙일 반응 줄 (아카이브만 쓴다) */
  renderReactions?: RenderReactions;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [editing, setEditing] = useState(target === "draft");
  const [text, setText] = useState(memo?.body ?? "");
  const [confirming, setConfirming] = useState(false);
  const mine = memo?.authorId === meId;

  useLayoutEffect(() => {
    const update = () => {
      const anchor = document.querySelector(anchorSelector(target));
      const box = ref.current;
      if (!anchor || !box) return setPos(null);
      const r = anchor.getBoundingClientRect();
      const main = anchor.closest("main")?.getBoundingClientRect();
      if (main && (r.bottom < main.top || r.top > main.bottom)) return setPos(null);
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
      const below = r.bottom + 6;
      const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below;
      setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
    };
    update();
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    window.addEventListener(PIN_MOVE_EVENT, schedule);
    const ro = new ResizeObserver(schedule);
    if (ref.current) ro.observe(ref.current);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.removeEventListener(PIN_MOVE_EVENT, schedule);
      ro.disconnect();
    };
  });

  // 처음엔 자리를 재느라 숨겨 두므로 autoFocus 가 먹지 않는다. 자리를 잡은 뒤에 포커스를 준다.
  const shown = pos !== null;
  useEffect(() => {
    if (shown && editing) ref.current?.querySelector("textarea")?.focus();
  }, [shown, editing]);

  useEffect(() => {
    if (!ref.current) return;
    const anim = animate(ref.current, { opacity: [0, 1], translateY: [4, 0], duration: 200, ease: "outCubic" });
    return () => void anim.revert();
  }, [target]);

  async function save() {
    if (!text.trim()) return;
    if (await onSave(text) && target !== "draft") setEditing(false);
  }

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={target === "draft" ? "새 메모" : "메모"}
      className="fixed z-50 w-[min(20rem,calc(100vw-16px))] box-pop bg-paper p-3"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0, visibility: "hidden" }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (editing && target !== "draft") {
            setEditing(false);
            setText(memo?.body ?? "");
          } else onClose();
        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && editing) {
          e.preventDefault();
          void save();
        }
      }}
    >
      <div className="mb-2 flex items-center gap-2 text-[10.5px] text-muted tabular-nums">
        <span className="label-caps text-[10px] text-ink">
          {target === "draft" ? "New memo" : `Memo ${number ?? ""}`}
        </span>
        <span>{location}</span>
        <button onClick={onClose} className="ml-auto hover:text-ink" aria-label="메모 닫기">
          닫기
        </button>
      </div>

      {editing ? (
        <>
          <AutoTextarea
            value={text}
            onChange={setText}
            maxLength={DOCUMENT_MEMO_MAX_LENGTH}
            rows={3}
            maxHeight="14rem"
            placeholder="메모를 적어 주세요"
            aria-label="메모 내용"
            className="w-full border-b border-line-soft py-1 text-[12.5px] leading-[1.7] placeholder:text-muted/70 focus:border-ink"
          />
          <div className="mt-2 flex items-center justify-end gap-3 text-[11px]">
            <span className="mr-auto text-[10px] text-muted">Ctrl+Enter 로 저장</span>
            <button
              onClick={() => (target === "draft" ? onClose() : (setEditing(false), setText(memo?.body ?? "")))}
              className="text-muted hover:text-ink"
            >
              취소
            </button>
            <button
              onClick={save}
              disabled={busy || !text.trim()}
              className="font-semibold hover:underline disabled:font-normal disabled:text-muted disabled:no-underline"
            >
              저장
            </button>
          </div>
        </>
      ) : (
        memo && (
          <>
            <p className="thin-scroll max-h-56 overflow-y-auto text-[12.5px] leading-[1.7] whitespace-pre-wrap break-words">
              <EmojiText text={memo.body} />
            </p>
            <div className="mt-2 flex items-center gap-3 text-[10.5px] text-muted tabular-nums">
              <span title={formatDateTime(memo.createdAt)}>
                {memo.authorName ?? "알 수 없음"} · {formatShort(memo.createdAt)}
                {memo.updatedAt !== memo.createdAt && " (고침)"}
              </span>
              {mine && (
                <>
                  <button onClick={() => setEditing(true)} className="ml-auto hover:text-ink">
                    고치기
                  </button>
                  <button onClick={() => setConfirming(true)} disabled={busy} className="hover:text-danger">
                    지우기
                  </button>
                </>
              )}
            </div>
            {renderReactions?.("memo", memo.id)}
            <Comments
              memo={memo}
              meId={meId}
              busy={busy}
              onComment={onComment}
              onDeleteComment={onDeleteComment}
              renderReactions={renderReactions}
            />
            <ConfirmDialog
              open={confirming}
              title="메모를 지울까요?"
              message={memo.comments.length ? `달린 댓글 ${memo.comments.length}개도 함께 지워집니다.` : undefined}
              confirmLabel="지우기"
              pending={busy}
              onCancel={() => setConfirming(false)}
              onConfirm={async () => {
                if (await onDelete()) setConfirming(false);
              }}
            />
          </>
        )
      )}
    </div>,
    document.body,
  );
}

/** 메모 말풍선 아래의 댓글 목록과 입력칸. 누구나 달 수 있고, 지우기는 적은 사람만. */
function Comments({
  memo,
  meId,
  busy,
  onComment,
  onDeleteComment,
  renderReactions,
}: {
  memo: MemoThread;
  meId: number;
  busy: boolean;
  onComment: (body: string) => Promise<boolean>;
  onDeleteComment: (commentId: number) => Promise<boolean>;
  renderReactions?: RenderReactions;
}) {
  const [draft, setDraft] = useState("");
  const readOnly = useReadOnly();
  const listRef = useRef<HTMLUListElement>(null);
  const count = memo.comments.length;

  // 새 댓글이 달리면 목록 맨 아래가 보이게
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);

  async function submit() {
    if (!draft.trim() || busy) return;
    if (await onComment(draft)) setDraft("");
  }

  // 방문자에게 빈 댓글 칸은 보여 줄 것이 없다
  if (readOnly && count === 0) return null;

  return (
    <div className="mt-3 border-t border-line-soft pt-2.5">
      <p className="mb-1.5 text-[10.5px] font-semibold text-muted">
        댓글 <span className="tabular-nums">{count}</span>
      </p>
      {count > 0 && (
        <ul ref={listRef} className="thin-scroll mb-2 max-h-44 space-y-2 overflow-y-auto border-l border-line-soft pl-2.5">
          {memo.comments.map((c) => (
            <li key={c.id} className="group/comment">
              <p className="text-[12px] leading-[1.65] whitespace-pre-wrap break-words"><EmojiText text={c.body} /></p>
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted tabular-nums">
                <span title={formatDateTime(c.createdAt)}>
                  {c.authorName ?? "알 수 없음"} · {formatShort(c.createdAt)}
                </span>
                {c.authorId === meId && (
                  <button
                    onClick={() => void onDeleteComment(c.id)}
                    disabled={busy}
                    className="hover:text-danger md:opacity-0 md:group-hover/comment:opacity-100 md:focus:opacity-100"
                  >
                    지우기
                  </button>
                )}
              </div>
              {renderReactions?.("memoComment", c.id)}
            </li>
          ))}
        </ul>
      )}
      {/* 방문자는 댓글을 읽고 반응만 단다 */}
      {!readOnly && (
        <div className="flex items-end gap-2">
          <AutoTextarea
            value={draft}
            onChange={setDraft}
            maxLength={DOCUMENT_MEMO_MAX_LENGTH}
            rows={1}
            maxHeight="8rem"
            placeholder="댓글 달기"
            aria-label="댓글"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                e.stopPropagation();
                void submit();
              }
            }}
            className="min-h-7 flex-1 border-b border-line-soft py-1 text-[12px] leading-[1.65] placeholder:text-muted/70 focus:border-ink"
          />
          <button
            onClick={submit}
            disabled={busy || !draft.trim()}
            title="Ctrl+Enter"
            className="shrink-0 pb-1.5 text-[11px] font-semibold hover:underline disabled:font-normal disabled:text-muted disabled:no-underline"
          >
            남기기
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * 화면 오른쪽에 붙는 책갈피·메모 목록. 뷰어를 계속 만질 수 있도록 바탕을 막지 않는다.
 */
export function AnnotationPanel({
  annotations,
  hidden,
  current,
  active,
  onClose,
  onJump,
  onOpenMemo,
  onRemoveBookmark,
}: {
  annotations: DocumentAnnotations;
  hidden: boolean;
  current: number;
  active: MemoTarget | null;
  onClose: () => void;
  onJump: (page: number) => void;
  onOpenMemo: (memo: DocumentMemo) => void;
  onRemoveBookmark: (page: number) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const readOnly = useReadOnly();
  const { bookmarks, memos } = annotations;
  const byPage = [...groupMemos(memos)];

  useLayoutEffect(() => {
    if (!ref.current) return;
    const a = animate(ref.current, { translateX: ["100%", "0%"], duration: 420, ease: "outQuart" });
    return () => void a.revert();
  }, []);

  return createPortal(
    <aside
      ref={ref}
      aria-label="책갈피와 메모"
      className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-paper/95 shadow-[-12px_0_40px_rgba(0,0,0,0.06)] backdrop-blur-sm sm:w-[22rem]"
    >
      <div className="rule-b flex h-16 shrink-0 items-center justify-between px-5 [--rule-inset:1.25rem]">
        <span className="label-caps text-[11px]">
          Bookmark <span className="text-muted tabular-nums">{bookmarks.length}</span>
          <span className="mx-2 text-line-soft">/</span>
          Memo <span className="text-muted tabular-nums">{memos.length}</span>
        </span>
        <button onClick={onClose} className="text-[11px] text-muted hover:text-ink" aria-label="목록 닫기">
          닫기
        </button>
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        <Section title="책갈피">
          {bookmarks.length === 0 ? (
            <Empty>{readOnly ? "꽂힌 책갈피가 없습니다." : "페이지 오른쪽 위의 책갈피 표시나 도구 줄의 책갈피 버튼으로 꽂을 수 있습니다."}</Empty>
          ) : (
            <ul className="flex flex-wrap gap-1.5 px-5 pb-4">
              {bookmarks.map((b) => (
                <li
                  key={b.page}
                  className={`group/bm flex items-center overflow-hidden rounded-full text-[11.5px] tabular-nums ${
                    b.page === current ? "border-transparent bg-line-soft" : "border-transparent bg-wash"
                  }`}
                >
                  <button
                    onClick={() => onJump(b.page)}
                    className="flex items-center gap-1.5 py-1 pr-1 pl-2 hover:bg-wash"
                    title={`${b.createdByName ?? "알 수 없음"} 님이 ${formatDateTime(b.createdAt)} 에 꽂음`}
                  >
                    <RibbonGlyph filled small />
                    {b.page}쪽
                  </button>
                  {!readOnly && (
                    <button
                      onClick={() => onRemoveBookmark(b.page)}
                      aria-label={`${b.page}쪽 책갈피 빼기`}
                      title="책갈피 빼기"
                      className="px-1.5 py-1 text-muted hover:text-danger"
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="메모" note={hidden ? "가리는 중" : undefined}>
          {memos.length === 0 ? (
            <Empty>{readOnly ? "남겨진 메모가 없습니다." : "도구 줄의 메모 달기 버튼을 켠 뒤 페이지 위의 자리를 눌러 메모를 남길 수 있습니다."}</Empty>
          ) : (
            byPage.map(([page, list]) => (
              <div key={page} className="pb-2">
                <button
                  onClick={() => onJump(page)}
                  className="px-5 pt-1 pb-1.5 text-[10.5px] font-semibold text-muted tabular-nums hover:text-ink"
                >
                  {page}쪽
                </button>
                <ul>
                  {list.map((m, i) => (
                    <li key={m.id}>
                      <button
                        onClick={() => onOpenMemo(m)}
                        className={`flex w-full gap-2.5 px-5 py-2 text-left transition-colors hover:bg-wash ${
                          active === m.id ? "bg-wash" : ""
                        }`}
                      >
                        <span className="mt-0.5 flex h-4 min-w-4 shrink-0 items-center justify-center rounded-[8px_8px_8px_0] bg-[#f4d35e] px-1 text-[9px] font-semibold tabular-nums">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-[12.5px] leading-[1.7] break-words">{m.body}</span>
                          <span className="mt-0.5 block text-[10.5px] text-muted tabular-nums">
                            {m.authorName ?? "알 수 없음"} · {formatShort(m.createdAt)}
                            {m.comments.length > 0 && ` · 댓글 ${m.comments.length}`}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </Section>
      </div>
    </aside>,
    document.body,
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rule-b pt-4 [--rule-inset:1.25rem]">
      <h3 className="mb-2 flex items-center gap-2 px-5 text-[11px] font-semibold">
        {title}
        {note && <span className="text-[10px] font-normal text-muted">{note}</span>}
      </h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 pb-5 text-xs leading-relaxed text-muted">{children}</p>;
}

/** 쪽 위쪽에 걸린 책갈피 리본 */
export function RibbonGlyph({ filled, small }: { filled?: boolean; small?: boolean }) {
  const [w, h] = small ? [8, 10] : [12, 16];
  return (
    <svg
      viewBox="0 0 12 16"
      width={w}
      height={h}
      aria-hidden
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    >
      <path d="M1.5 0.5h9v15L6 12 1.5 15.5z" />
    </svg>
  );
}

/** 핀 + 더하기: 메모 달기 */
export function MemoGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M2.5 2.5h11v8h-6l-3 3v-3h-2z" strokeLinejoin="round" />
      <path d="M8 4.5v4M6 6.5h4" />
    </svg>
  );
}

/** 눈 (가리기 모드면 빗금) */
export function EyeGlyph({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
      {off && <path d="M2.5 13.5l11-11" />}
    </svg>
  );
}

/** 목록 */
export function ListGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M5.5 4h8M5.5 8h8M5.5 12h8" />
      <path d="M2.5 4h1M2.5 8h1M2.5 12h1" />
    </svg>
  );
}
