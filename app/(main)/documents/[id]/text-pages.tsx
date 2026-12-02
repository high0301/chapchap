"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ReactionBar } from "@/app/components/reaction-bar";
import { useReadOnly } from "@/app/components/read-only";
import { cn } from "@/lib/utils";
import type { DocumentAnnotations } from "@/lib/types";
import { anchorSelector, annotationRequest, EyeGlyph, MemoGlyph, MemoPopover, Pin, type Draft, type MemoTarget } from "./pdf-annotations";

const noopSubscribe = () => () => {};

/**
 * txt 문서 보기. 줄마다 메모 핀을 붙일 수 있다 (게시판 대화의 메모와 같은 방식).
 * PDF 메모와 같은 표·API 를 쓰고, page 칸에 줄 번호(1부터)를 넣는다.
 * 핀 자리는 줄 번호 + 그 줄 상자 안의 비율이라, 화면 폭이 바뀌어도 같은 줄 옆에 남는다.
 */
export function TextPages({
  text,
  documentId,
  meId,
  initial,
  openMemoId,
}: {
  text: string;
  documentId: number;
  meId: number;
  initial: DocumentAnnotations;
  /** 처음부터 열어 둘 메모 (알림을 눌러 들어온 경우) */
  openMemoId: number | null;
}) {
  const lines = useMemo(() => text.split(/\r?\n/), [text]);
  const [annotations, setAnnotations] = useState(initial);
  const [placing, setPlacing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<number | null>(() =>
    openMemoId !== null && initial.memos.some((m) => m.id === openMemoId) ? openMemoId : null,
  );
  const [busy, setBusy] = useState(false);
  // 방문자: 메모 달기 버튼을 숨긴다 (메모 보기·가리기·반응은 그대로)
  const readOnly = useReadOnly();
  // 말풍선은 document.body 에 붙이므로 브라우저에 올라온 뒤에만 그린다.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const api = `/api/documents/${documentId}`;
  const { memos } = annotations;

  const target: MemoTarget | null = hidden ? null : draft ? "draft" : active;
  const activeMemo = memos.find((m) => m.id === active) ?? null;
  const numberOf = (id: number) => memos.findIndex((m) => m.id === id) + 1;

  // 열어 둔 메모가 있으면 그 핀이 화면 가운데 오게 하고, 새로고침해도 다시 열리지 않게 주소에서 뺀다.
  useEffect(() => {
    if (openMemoId === null) return;
    document.querySelector(anchorSelector(openMemoId))?.scrollIntoView({ block: "center" });
    const url = new URL(window.location.href);
    url.searchParams.delete("memo");
    window.history.replaceState(window.history.state, "", url);
  }, [openMemoId]);

  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPlacing(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [placing]);

  async function run(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    const data = await annotationRequest(url, method, body);
    setBusy(false);
    if (data) setAnnotations({ bookmarks: data.bookmarks, memos: data.memos });
    return data;
  }

  const close = () => {
    setDraft(null);
    setActive(null);
  };

  return (
    <section>
      <div className="mb-6 flex items-center gap-1 text-[11px] text-muted">
        {!readOnly && (
          <ToolButton
            on={placing}
            onClick={() => {
              setPlacing((v) => !v);
              setHidden(false);
            }}
            label={placing ? "자리를 누르세요 · Esc 로 끄기" : "메모 달기"}
          >
            <MemoGlyph />
          </ToolButton>
        )}
        <ToolButton
          on={hidden}
          onClick={() => {
            setHidden((v) => !v);
            setPlacing(false);
          }}
          label={hidden ? "메모 보이기" : "메모 가리기"}
        >
          <EyeGlyph off={hidden} />
        </ToolButton>
        {memos.length > 0 && <span className="ml-2 tabular-nums">메모 {memos.length}</span>}
      </div>

      <div
        className={cn("text-sm leading-7 break-words whitespace-pre-wrap", placing && !hidden && "cursor-crosshair")}
        onClick={(e) => {
          if (!placing || hidden) return;
          const row = (e.target as HTMLElement).closest<HTMLElement>("[data-text-line]");
          if (!row) return;
          const r = row.getBoundingClientRect();
          setActive(null);
          setDraft({
            page: Number(row.dataset.textLine),
            x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
            y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
          });
          setPlacing(false);
        }}
      >
        {lines.map((line, i) => {
          const n = i + 1;
          const here = hidden ? [] : memos.filter((m) => m.page === n);
          const draftHere = !hidden && draft?.page === n;
          return (
            <div key={i} data-text-line={n} className="relative min-h-7">
              {line}
              {(here.length > 0 || draftHere) && (
                <div className="pointer-events-none absolute inset-0 z-[4]">
                  {here.map((m) => (
                    <Pin
                      key={m.id}
                      target={m.id}
                      x={m.x}
                      y={m.y}
                      label={String(numberOf(m.id))}
                      active={active === m.id}
                      onOpen={() => {
                        setDraft(null);
                        setActive(active === m.id ? null : m.id);
                      }}
                      onDrop={m.authorId === meId ? (x, y) => void run(`${api}/memos/${m.id}`, "PATCH", { x, y }) : undefined}
                    />
                  ))}
                  {draftHere && <Pin target="draft" x={draft.x} y={draft.y} label="+" active onDrop={(x, y) => setDraft({ ...draft, x, y })} />}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {mounted && target !== null && (
        <MemoPopover
          key={target === "draft" ? "draft" : target}
          target={target}
          memo={activeMemo}
          number={activeMemo ? numberOf(activeMemo.id) : null}
          location={`${draft?.page ?? activeMemo?.page}번째 줄`}
          meId={meId}
          busy={busy}
          onClose={close}
          onSave={async (body) => {
            if (target === "draft") {
              const data = await run(`${api}/memos`, "POST", { ...draft, body });
              if (!data) return false;
              setDraft(null);
              setActive(data.id ?? null);
              return true;
            }
            return !!(await run(`${api}/memos/${target}`, "PATCH", { body }));
          }}
          onDelete={async () => {
            const ok = !!(await run(`${api}/memos/${target}`, "DELETE"));
            if (ok) setActive(null);
            return ok;
          }}
          onComment={async (body) => !!(await run(`${api}/memos/${target}/comments`, "POST", { body }))}
          onDeleteComment={async (id) => !!(await run(`${api}/memos/${target}/comments/${id}`, "DELETE"))}
          renderReactions={(kind, id) => {
            const reactions =
              kind === "memo" ? activeMemo?.reactions : activeMemo?.comments.find((c) => c.id === id)?.reactions;
            if (!reactions) return null;
            return (
              <ReactionBar
                className={kind === "memo" ? "mt-2.5" : "mt-1"}
                reactions={reactions}
                meId={meId}
                onToggle={async (key) => {
                  // 반응 줄이 먼저 바꿔 보여 주므로 busy 로 막지 않는다.
                  const data = await annotationRequest(`${api}/reactions`, "POST", { kind, id, key });
                  if (data) setAnnotations({ bookmarks: data.bookmarks, memos: data.memos });
                }}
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
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-full px-2.5 transition-colors",
        on ? "bg-ink text-paper" : "text-muted hover:bg-wash hover:text-ink",
      )}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
