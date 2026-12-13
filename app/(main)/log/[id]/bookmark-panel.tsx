"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate } from "animejs";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { ReactionBar } from "@/app/components/reaction-bar";
import { formatDateTime, formatShort } from "@/lib/time";
import { scriptText } from "@/lib/export/shared";
import { BOOKMARK_NOTE_MAX_LENGTH, type Post, type ReactionKey } from "@/lib/types";
import { EmojiText } from "@/app/components/emoji-text";
import { useReadOnly } from "@/app/components/read-only";

type Props = {
  logId: number;
  me: { id: number };
  /** 책갈피가 꽂힌 글, 오래된 순 */
  entries: Post[];
  activeId: number | null;
  onClose: () => void;
  onJump: (postId: number) => void;
  onChanged: (posts: Post[]) => void;
};

/**
 * 화면 오른쪽에 떠 있는 책갈피 목록. 레이아웃을 밀지 않도록 body 에 fixed 로 띄운다.
 * 왼쪽의 투명한 영역을 누르면 닫힌다. 항목을 누르면 그 글로 이동한다.
 */
export function BookmarkPanel({ logId, me, entries, activeId, onClose, onJump, onChanged }: Props) {
  const ref = useRef<HTMLElement>(null);
  const readOnly = useReadOnly();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = animate(el, { translateX: ["100%", "0%"], duration: 420, ease: "outQuart" });
    return () => {
      a.revert();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 방금 꽂은 책갈피가 목록에서 보이도록
  useEffect(() => {
    if (activeId === null) return;
    ref.current
      ?.querySelector(`[data-bookmark-id="${activeId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeId, entries.length]);

  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="min-w-0 flex-1" onClick={onClose} aria-hidden />
      <aside
        ref={ref}
        aria-label="책갈피"
        className="flex h-full w-full shrink-0 flex-col border-l border-line bg-paper/95 shadow-[-12px_0_40px_rgba(0,0,0,0.06)] backdrop-blur-sm sm:w-[22rem]"
      >
        <div className="rule-b flex h-16 shrink-0 items-center justify-between px-5 [--rule-inset:1.25rem]">
          <span className="label-caps text-[11px]">
            Bookmark <span className="text-muted tabular-nums">{entries.length}</span>
          </span>
          <button onClick={onClose} className="text-[11px] text-muted hover:text-ink" aria-label="책갈피 닫기">
            닫기
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
          {entries.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs leading-relaxed text-muted">
              아직 책갈피가 없습니다.
              {!readOnly && (
                <>
                  <br />글 옆의 책갈피 표시를 눌러 꽂을 수 있습니다.
                </>
              )}
            </p>
          ) : (
            <ul>
              {entries.map((p) => (
                <BookmarkEntry
                  key={p.id}
                  post={p}
                  logId={logId}
                  me={me}
                  active={p.id === activeId}
                  onJump={onJump}
                  onChanged={onChanged}
                />
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

function excerpt(p: Post) {
  const text = p.body.replace(/\s+/g, " ").trim();
  if (text && p.script) return `${text} → ${scriptText(p.script).replace(/\s+/g, " ")}`;
  if (text) return text;
  if (p.dice) return `주사위 ${p.dice.notation} = ${p.dice.total}`;
  return "";
}

function BookmarkEntry({
  post,
  logId,
  me,
  active,
  onJump,
  onChanged,
}: {
  post: Post;
  logId: number;
  me: { id: number };
  active: boolean;
  onJump: (postId: number) => void;
  onChanged: (posts: Post[]) => void;
}) {
  const bookmark = post.bookmark!;
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // 방문자: 책갈피와 메모를 보고 메모에 이모지 반응만 단다. 메모 쓰기·지우기, 책갈피 빼기는 숨긴다.
  const readOnly = useReadOnly();
  const base = `/api/logs/${logId}/posts/${post.id}/bookmark`;

  async function request(url: string, method: "POST" | "DELETE", body?: unknown) {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "실패했습니다.");
      if (data.post) onChanged([data.post]);
      return true;
    } catch (e) {
      alert((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** 반응 줄이 먼저 바꿔 보여 주므로 busy 로 막지 않는다. */
  async function react(noteId: number, key: ReactionKey) {
    try {
      const res = await fetch(`${base}/notes/${noteId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "실패했습니다.");
      if (data.post) onChanged([data.post]);
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async function addNote() {
    if (!draft.trim()) return;
    if (await request(`${base}/notes`, "POST", { body: draft })) setDraft("");
  }

  async function removeBookmark() {
    await request(base, "DELETE");
    setConfirming(false);
  }

  return (
    <li
      data-bookmark-id={post.id}
      className={`rule-b px-5 py-4 transition-colors [--rule-inset:1.25rem] ${active ? "bg-wash" : ""}`}
    >
      <button
        onClick={() => onJump(post.id)}
        className="group block w-full text-left"
        title={`${bookmark.createdByName ?? "알 수 없음"} 님이 ${formatDateTime(bookmark.createdAt)} 에 꽂음`}
      >
        <span className="flex items-baseline gap-2">
          <BookmarkGlyph filled className="relative top-[2px] shrink-0" />
          <span className={`truncate text-[13px] ${post.kind === "narration" ? "font-bold" : "font-semibold"}`}>
            {post.character?.name ?? "지문"}
          </span>
          <span className="ml-auto shrink-0 text-[10.5px] text-muted tabular-nums">{formatShort(post.createdAt)}</span>
        </span>
        <span className="mt-1 line-clamp-2 text-[12.5px] leading-[1.7] text-ink-soft group-hover:text-ink">
          {excerpt(post)}
        </span>
      </button>

      {bookmark.notes.length > 0 && (
        <ul className="mt-3 space-y-2.5 border-l border-line-soft pl-3">
          {bookmark.notes.map((n) => (
            <li key={n.id} className="group/note">
              <p className="text-[12.5px] leading-[1.7] whitespace-pre-wrap break-words"><EmojiText text={n.body} /></p>
              <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-muted tabular-nums">
                <span title={formatDateTime(n.createdAt)}>
                  {n.authorName ?? "알 수 없음"} · {formatShort(n.createdAt)}
                </span>
                {!readOnly && n.authorId === me.id && (
                  <button
                    onClick={() => request(`${base}/notes/${n.id}`, "DELETE")}
                    disabled={busy}
                    className="hover:text-danger md:opacity-0 md:group-hover/note:opacity-100 md:focus:opacity-100"
                  >
                    지우기
                  </button>
                )}
              </div>
              <ReactionBar className="mt-1" reactions={n.reactions} meId={me.id} onToggle={(key) => react(n.id, key)} />
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <>
          <div className="mt-3 flex items-end gap-2">
            <AutoTextarea
              value={draft}
              onChange={setDraft}
              maxLength={BOOKMARK_NOTE_MAX_LENGTH}
              rows={1}
              maxHeight="10rem"
              placeholder="메모 덧붙이기"
              aria-label="메모"
              className="min-h-8 flex-1 border-b border-line-soft bg-transparent py-1 text-[12.5px] leading-[1.7] placeholder:text-muted/70 focus:border-ink"
            />
            <button
              onClick={addNote}
              disabled={busy || !draft.trim()}
              className="shrink-0 pb-1.5 text-[11px] font-semibold hover:underline disabled:font-normal disabled:text-muted disabled:no-underline"
            >
              남기기
            </button>
          </div>

          <div className="mt-2 text-right">
            <button
              onClick={() => (bookmark.notes.length ? setConfirming(true) : removeBookmark())}
              disabled={busy}
              className="text-[10.5px] text-muted hover:text-danger"
            >
              책갈피 빼기
            </button>
          </div>
          <ConfirmDialog
            open={confirming}
            title="책갈피를 뺄까요?"
            message={`달려 있는 메모 ${bookmark.notes.length}개도 함께 지워집니다.`}
            confirmLabel="빼기"
            pending={busy}
            onCancel={() => setConfirming(false)}
            onConfirm={removeBookmark}
          />
        </>
      )}
    </li>
  );
}

export function BookmarkGlyph({ filled, className = "" }: { filled?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 12 14"
      width="10"
      height="12"
      aria-hidden
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    >
      <path d="M1.5 1h9v12L6 9.8 1.5 13z" />
    </svg>
  );
}
