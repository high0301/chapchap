"use client";

import { startTransition, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ExcerptBar, ExcerptGlyph, ExcerptImageDialog, nextRange, rangeBounds, type ExcerptRange } from "@/app/components/excerpt-image";
import { ReactionBar } from "@/app/components/reaction-bar";
import { useReadOnly } from "@/app/components/read-only";
import { cx } from "@/lib/cx";
import type { ChatItem, ChatSpeaker } from "@/lib/chat-parse";
import type { BoardMemo, BoardReactionTarget, ReactionKey } from "@/lib/types";
import { anchorSelector, dropOnRow, EyeGlyph, MemoGlyph, MemoPopover, Pin, type MemoTarget } from "../../documents/[id]/pdf-annotations";
import {
  addBoardMemo,
  addBoardMemoComment,
  deleteBoardMemo,
  deleteBoardMemoComment,
  toggleBoardReaction,
  updateBoardMemo,
  type BoardMemoResult,
} from "../actions";
import { ChatView } from "../chat-view";

type Draft = { itemIndex: number; x: number; y: number };

const noopSubscribe = () => () => {};

/** 발췌 이미지에 한 번에 담을 수 있는 줄 수 (너무 길면 이미지를 만들다 실패한다) */
const EXCERPT_MAX = 100;

/**
 * 대화 위에 PDF 처럼 메모 핀을 붙인다. "메모 달기" 를 켜고 대화의 아무 자리나 누르면 그 줄에 핀이 꽂힌다.
 * 핀 자리는 줄 순서 + 그 줄 상자 안의 비율이라, 화면 폭이 바뀌어도 같은 메시지 옆에 남는다.
 */
export function AnnotatedChat({
  postId,
  title,
  items,
  speakers,
  initialMemos,
  meId,
  openMemoId,
}: {
  postId: number;
  /** 발췌 이미지 위에 쓰는 게시물 제목 */
  title: string;
  items: ChatItem[];
  speakers: ChatSpeaker[];
  initialMemos: BoardMemo[];
  meId: number;
  /** 처음부터 열어 둘 메모 (알림을 눌러 들어온 경우) */
  openMemoId: number | null;
}) {
  const [memos, setMemos] = useState(initialMemos);
  const [placing, setPlacing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<number | null>(() =>
    openMemoId !== null && initialMemos.some((m) => m.id === openMemoId) ? openMemoId : null,
  );
  const [busy, startBusy] = useTransition();
  const chatBox = useRef<HTMLDivElement>(null);
  // 발췌: 범위를 고르는 중인지, 고른 범위, 이미지 창을 띄웠는지
  const [excerpting, setExcerpting] = useState(false);
  const [range, setRange] = useState<ExcerptRange | null>(null);
  const [making, setMaking] = useState(false);
  const bounds = rangeBounds(range);
  const count = bounds ? bounds[1] - bounds[0] + 1 : 0;
  // 방문자(읽기 전용)는 메모를 볼 수만 있다. 메모 달기 버튼을 숨긴다.
  const readOnly = useReadOnly();
  // 말풍선은 document.body 에 붙이므로 브라우저에 올라온 뒤에만 그린다(서버 렌더링에서는 document 가 없다).
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // 원문을 고쳐 줄 수가 줄었으면, 넘친 메모는 마지막 줄에 붙여 보여 준다.
  const last = Math.max(0, items.length - 1);
  const at = (m: { itemIndex: number }) => Math.min(m.itemIndex, last);
  const target: MemoTarget | null = draft ? "draft" : active;
  const activeMemo = memos.find((m) => m.id === active) ?? null;

  // 열어 둔 메모가 있으면 그 핀이 화면 가운데 오게 한다(핀이 화면 밖이면 말풍선이 뜨지 않는다).
  useEffect(() => {
    if (openMemoId === null) return;
    document.querySelector(anchorSelector(openMemoId))?.scrollIntoView({ block: "center" });
  }, [openMemoId]);

  // 메모 달기 모드는 Esc 로 끈다.
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPlacing(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [placing]);

  function stopExcerpt() {
    setExcerpting(false);
    setRange(null);
    setMaking(false);
  }

  // 발췌 모드도 Esc 로 끈다 (이미지 창이 떠 있으면 창이 먼저 닫힌다).
  useEffect(() => {
    if (!excerpting || making) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopExcerpt();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [excerpting, making]);

  /** 서버 액션을 부르고 돌아온 메모 목록으로 갈아 끼운다. 실패하면 알리고 null */
  function run(call: () => Promise<BoardMemoResult>) {
    return new Promise<BoardMemoResult | null>((resolve) => {
      startBusy(async () => {
        const r = await call().catch(() => ({ error: "실패했습니다." }) as BoardMemoResult);
        if (r.error) {
          alert(r.error);
          resolve(null);
          return;
        }
        if (r.memos) setMemos(r.memos);
        resolve(r);
      });
    });
  }

  /** 메모·메모 댓글의 반응을 켜고 끈다. 반응 줄이 먼저 바꿔 보여 주므로 busy 로 막지 않는다. */
  async function react(target: BoardReactionTarget, key: ReactionKey) {
    const r = await toggleBoardReaction(postId, target, key).catch(() => ({ error: "실패했습니다." }) as BoardMemoResult);
    if (r.error) alert(r.error);
    const next = r.memos;
    if (next) startTransition(() => setMemos(next));
  }

  /** index 번째 줄에 있던 핀을 끌어 놓은 자리 */
  function dropSpot(index: number, x: number, y: number): Draft {
    const rows = chatBox.current!.querySelectorAll<HTMLElement>("[data-chat-item]");
    const spot = dropOnRow(rows, rows[index], y);
    return { itemIndex: Number(spot.row.dataset.chatItem), x, y: spot.y };
  }

  async function moveMemo(id: number, spot: Draft) {
    // 저장을 기다리는 동안 핀이 원래 줄로 튀지 않게 먼저 옮겨 두고, 실패하면 되돌린다.
    const before = memos;
    setMemos(before.map((m) => (m.id === id ? { ...m, ...spot } : m)));
    if (!(await run(() => updateBoardMemo(postId, id, spot)))) setMemos(before);
  }

  function close() {
    setDraft(null);
    setActive(null);
  }

  function describe(index: number) {
    const it = items[index];
    if (!it) return "";
    if (it.type === "date") return it.text;
    if (!it.speaker) return "지문";
    return speakers.find((s) => s.name === it.speaker)?.label ?? it.speaker;
  }

  const numberOf = (id: number) => memos.findIndex((m) => m.id === id) + 1;

  return (
    <section className="py-6">
      {/* 내려가도 위에 붙어 있는 도구 줄 (자리 계산은 documents 의 pdf-pages Toolbar 와 같다). BGM 플레이어가 가리는 폭만큼 비켜 선다. 발췌 음영이 좌우로 나오는 만큼 넓혀 가린다 */}
      <div className="sticky -top-8 z-10 -mx-3 -mt-2 mb-4 flex flex-wrap items-center gap-1 bg-paper py-2 pr-[max(0.75rem,calc(var(--bgm-reserve,0px)-0.5rem))] pl-3 text-[11px] text-muted md:-top-14">
        {!readOnly && (
          <ToolButton
            on={placing}
            onClick={() => {
              setPlacing((v) => !v);
              setHidden(false);
              stopExcerpt();
            }}
            label={placing ? "자리를 누르세요 · Esc 로 끄기" : "메모 달기"}
          >
            <MemoGlyph />
          </ToolButton>
        )}
        <ToolButton on={hidden} onClick={() => setHidden((v) => !v)} label={hidden ? "메모 보이기" : "메모 가리기"}>
          <EyeGlyph off={hidden} />
        </ToolButton>
        <ToolButton
          on={excerpting}
          onClick={() => {
            if (excerpting) return stopExcerpt();
            setExcerpting(true);
            setPlacing(false);
          }}
          label="발췌"
        >
          <ExcerptGlyph />
        </ToolButton>
        {memos.length > 0 && <span className="ml-2 tabular-nums">메모 {memos.length}</span>}
      </div>

      <div
        ref={chatBox}
        className={cx((placing && !hidden) || excerpting ? "cursor-crosshair" : undefined, excerpting && "select-none")}
        onClick={(e) => {
          // 메모를 붙이거나 발췌 범위를 고르는 중에는 대화 속 링크를 열지 않는다
          if (excerpting || (placing && !hidden)) e.preventDefault();
          if (excerpting) {
            const row = (e.target as HTMLElement).closest<HTMLElement>("[data-chat-item]");
            if (row) setRange((r) => nextRange(r, Number(row.dataset.chatItem)));
            return;
          }
          if (!placing || hidden) return;
          const row = (e.target as HTMLElement).closest<HTMLElement>("[data-chat-item]");
          if (!row) return;
          const r = row.getBoundingClientRect();
          setActive(null);
          setDraft({
            itemIndex: Number(row.dataset.chatItem),
            x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
            y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
          });
          setPlacing(false);
        }}
      >
        <ChatView
          items={items}
          speakers={speakers}
          overlay={
            excerpting
              ? (i) =>
                  bounds && i >= bounds[0] && i <= bounds[1] ? (
                    <div className="pointer-events-none absolute -inset-x-2 -inset-y-0.5 bg-ink/[0.06] ring-1 ring-ink/15" />
                  ) : null
              : hidden
              ? undefined
              : (i) => {
                  const here = memos.filter((m) => at(m) === i);
                  const draftHere = draft?.itemIndex === i;
                  if (here.length === 0 && !draftHere) return null;
                  return (
                    <div className="pointer-events-none absolute inset-0 z-[4]">
                      {here.map((m) => (
                        <Pin
                          key={m.id}
                          target={m.id}
                          x={m.x}
                          y={m.y}
                          label={String(numberOf(m.id))}
                          active={active === m.id}
                          freeY
                          onOpen={() => {
                            setDraft(null);
                            setActive(active === m.id ? null : m.id);
                          }}
                          onDrop={m.authorId === meId ? (x, y) => void moveMemo(m.id, dropSpot(i, x, y)) : undefined}
                        />
                      ))}
                      {draftHere && (
                        <Pin target="draft" x={draft.x} y={draft.y} label="+" active freeY onDrop={(x, y) => setDraft(dropSpot(i, x, y))} />
                      )}
                    </div>
                  );
                }
          }
        />
      </div>

      {excerpting && (
        <ExcerptBar
          range={range}
          count={count}
          max={EXCERPT_MAX}
          unit="줄"
          onMake={() => setMaking(true)}
          onCancel={stopExcerpt}
        />
      )}
      {making && bounds && (
        <ExcerptImageDialog title={title} fileName={`archive-${postId}-${bounds[0] + 1}-${bounds[1] + 1}`} onClose={() => setMaking(false)}>
          <ChatView items={items.slice(bounds[0], bounds[1] + 1)} speakers={speakers} />
        </ExcerptImageDialog>
      )}

      {mounted && target !== null && (
        <MemoPopover
          key={target === "draft" ? "draft" : target}
          target={target}
          memo={activeMemo}
          number={activeMemo ? numberOf(activeMemo.id) : null}
          location={describe(draft?.itemIndex ?? (activeMemo ? at(activeMemo) : 0))}
          meId={meId}
          busy={busy}
          onClose={close}
          onSave={async (body) => {
            if (target === "draft") {
              const r = await run(() => addBoardMemo(postId, { ...draft!, body }));
              if (!r) return false;
              setDraft(null);
              setActive(r.id ?? null);
              return true;
            }
            return !!(await run(() => updateBoardMemo(postId, target, { body })));
          }}
          onDelete={async () => {
            if (target === "draft") return false;
            const ok = !!(await run(() => deleteBoardMemo(postId, target)));
            if (ok) setActive(null);
            return ok;
          }}
          onComment={async (body) => target !== "draft" && !!(await run(() => addBoardMemoComment(postId, target, body)))}
          onDeleteComment={async (id) =>
            target !== "draft" && !!(await run(() => deleteBoardMemoComment(postId, target, id)))
          }
          renderReactions={(kind, id) => {
            const reactions =
              kind === "memo" ? activeMemo?.reactions : activeMemo?.comments.find((c) => c.id === id)?.reactions;
            if (!reactions) return null;
            return (
              <ReactionBar
                className={kind === "memo" ? "mt-2.5" : "mt-1"}
                reactions={reactions}
                meId={meId}
                onToggle={(key) => react({ kind, id }, key)}
              />
            );
          }}
        />
      )}
    </section>
  );
}

function ToolButton({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "hl flex h-8 items-center gap-1.5 px-1",
        on ? "font-medium" : "text-muted hover:text-ink",
      )}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
