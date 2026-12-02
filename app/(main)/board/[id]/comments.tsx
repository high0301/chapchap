"use client";

import { useState, useTransition } from "react";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { Button } from "@/app/components/button";
import { ReactionBar } from "@/app/components/reaction-bar";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FormError } from "@/app/components/field";
import { formatShort } from "@/lib/time";
import { BOARD_COMMENT_MAX, type BoardComment } from "@/lib/types";
import { addBoardComment, deleteBoardComment, toggleBoardReaction } from "../actions";
import { EmojiText } from "@/app/components/emoji-text";
import { useReadOnly } from "@/app/components/read-only";

export function BoardComments({ postId, comments, meId }: { postId: number; comments: BoardComment[]; meId: number }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  // 방문자(읽기 전용)는 댓글을 볼 수만 있다
  const readOnly = useReadOnly();

  function submit() {
    if (!draft.trim()) return;
    start(async () => {
      const r = await addBoardComment(postId, draft);
      setError(r.error);
      if (!r.error) setDraft("");
    });
  }

  return (
    <section id="comments" className="mt-4 scroll-mt-6 pt-6">
      <h3 className="label-caps text-[11px] text-muted">댓글 {comments.length > 0 && comments.length}</h3>
      {comments.length > 0 && (
        <ul className="mt-3">
          {comments.map((c) => (
            <CommentRow key={c.id} postId={postId} comment={c} meId={meId} />
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="mt-4 box-soft focus-within:ring-2 focus-within:ring-ring/30">
          <AutoTextarea
            value={draft}
            onChange={setDraft}
            maxLength={BOARD_COMMENT_MAX}
            placeholder="댓글 달기"
            maxHeight="30vh"
            className="w-full px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted"
            onKeyDown={(e) => {
              // Ctrl/⌘ + Enter 로 바로 등록
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="flex items-center justify-end gap-3 px-2 pb-2">
            <FormError className="text-xs">{error}</FormError>
            <Button size="sm" variant="solid" onClick={submit} disabled={pending || !draft.trim()}>
              {pending ? "등록 중…" : "등록"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function CommentRow({ postId, comment, meId }: { postId: number; comment: BoardComment; meId: number }) {
  const mine = comment.authorId === meId;
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <li className="group -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-3">
      <div className="flex items-center gap-2 text-[11px] text-muted">
        <span className="text-ink">{comment.authorName ?? "알 수 없음"}</span>
        <span className="tabular-nums">{formatShort(comment.createdAt)}</span>
        {mine && (
          <button
            onClick={() => setConfirming(true)}
            className="ml-auto opacity-100 hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
          >
            삭제
          </button>
        )}
      </div>
      <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap"><EmojiText text={comment.body} /></p>
      <ReactionBar
        className="mt-2"
        reactions={comment.reactions}
        meId={meId}
        onToggle={async (key) => {
          const r = await toggleBoardReaction(postId, { kind: "comment", id: comment.id }, key).catch(() => ({ error: "실패했습니다." }));
          setError(r.error);
        }}
      />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      <ConfirmDialog
        open={confirming}
        title="댓글을 삭제할까요?"
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await deleteBoardComment(comment.id);
            setConfirming(false);
            setError(r.error);
          })
        }
      />
    </li>
  );
}
