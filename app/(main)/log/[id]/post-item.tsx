"use client";

import { memo, useState } from "react";
import { Avatar } from "@/app/components/avatar";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { formatDateTime, formatTime } from "@/lib/time";
import { POST_MAX_LENGTH, type CharacterImage, type Post } from "@/lib/types";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { BookmarkGlyph } from "./bookmark-panel";
import { DiceResultView } from "./dice-result";
import { ExpressionTags, type Look } from "./expression-tags";
import { EmojiText } from "@/app/components/emoji-text";
import { useReadOnly } from "@/app/components/read-only";

type Props = {
  post: Post;
  mine: boolean;
  logId: number;
  onChanged: (posts: Post[]) => void;
  /** 책갈피 표시를 눌렀을 때: 없으면 꽂고, 있으면 목록에서 보여 준다. */
  onBookmark: (post: Post) => void;
  /** 이 글 캐릭터의 표정 이미지 (내 캐릭터일 때만). 있으면 수정할 때 표정도 바꿀 수 있다. */
  images?: CharacterImage[];
  /** 발췌 범위에 든 글이면 바탕을 칠한다 */
  selected?: boolean;
};

export const PostItem = memo(function PostItem({ post, mine, logId, onChanged, onBookmark, images, selected }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [look, setLook] = useState<Look>({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const readOnly = useReadOnly();

  async function request(method: "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    try {
      const res = await fetch(`/api/logs/${logId}/posts/${post.id}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "실패했습니다.");
      return data;
    } catch (e) {
      alert((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const data = await request(
      "PATCH",
      images?.length
        ? { body: draft, standingImageId: look.standing ?? null, avatarImageId: look.profile ?? null }
        : { body: draft },
    );
    if (data?.post) {
      onChanged([data.post]);
      setEditing(false);
    }
  }

  async function remove() {
    // 삭제 결과는 실시간 동기화로 반영된다.
    await request("DELETE");
    setConfirming(false);
  }

  const notes = post.bookmark?.notes.length ?? 0;
  const meta = (
    <>
      <span className="text-[11px] text-muted tabular-nums" title={formatDateTime(post.createdAt)}>
        {formatTime(post.createdAt)}
        {post.editedAt && " · 수정됨"}
      </span>
      {/* 방문자는 책갈피를 꽂지 못하므로, 이미 꽂힌 글에서 목록을 여는 표시만 보인다. */}
      {(!readOnly || post.bookmark) && (
        <button
          onClick={() => onBookmark(post)}
          aria-label={post.bookmark ? "책갈피 보기" : "책갈피 꽂기"}
          title={post.bookmark ? `책갈피${notes ? ` · 메모 ${notes}` : ""}` : "책갈피 꽂기"}
          className={`flex items-center gap-1 self-center text-[10.5px] tabular-nums transition-opacity ${
            post.bookmark
              ? "text-ink"
              : "text-muted hover:text-ink md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
          }`}
        >
          <BookmarkGlyph filled={!!post.bookmark} />
          {notes > 0 && notes}
        </button>
      )}
    </>
  );

  // 방문자의 id 는 어떤 작성자와도 같지 않지만, 혹시 몰라 읽기 전용이면 수정·삭제를 아예 두지 않는다.
  const actions = mine && !readOnly && !editing && (
    <>
      <span className="flex gap-3 text-[11px] text-muted opacity-100 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 md:opacity-0">
        <button
          onClick={() => {
            setDraft(post.body);
            setLook({ standing: post.standingImageId ?? undefined, profile: post.avatarImageId ?? undefined });
            setEditing(true);
          }}
          className="hover:text-ink"
        >
          수정
        </button>
        <button onClick={() => setConfirming(true)} disabled={busy} className="hover:text-danger">
          삭제
        </button>
      </span>
      <ConfirmDialog
        open={confirming}
        title="이 글을 삭제할까요?"
        message="삭제한 글은 되돌릴 수 없습니다."
        pending={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={remove}
      />
    </>
  );

  const body = editing ? (
    <div className="mt-2">
      {images && <ExpressionTags images={images} value={look} onChange={setLook} disabled={busy} />}
      <AutoTextarea
        value={draft}
        onChange={setDraft}
        maxLength={POST_MAX_LENGTH}
        autoFocus
        className="w-full rounded-md border border-input px-3 py-2 text-[15px] leading-[1.85]"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="subtle" size="sm" onClick={() => setEditing(false)}>
          취소
        </Button>
        <Button variant="solid" size="sm" onClick={save} disabled={busy || (!draft.trim() && !post.dice)}>
          저장
        </Button>
      </div>
    </div>
  ) : null;

  if (post.kind === "narration") {
    return (
      <article data-post-id={post.id} className={`group rounded-2xl px-4 py-7 ${selected ? "bg-ink/[0.06]" : ""}`}>
        {editing ? (
          body
        ) : (
          post.body && (
            <p className="mx-auto max-w-[38rem] text-center text-[15.5px] leading-[1.95] font-bold whitespace-pre-wrap">
              <EmojiText text={post.body} />
            </p>
          )
        )}
        {post.dice && <DiceResultView dice={post.dice} center />}
        <div className="mt-3 flex items-center justify-center gap-3">
          {meta}
          {actions}
        </div>
      </article>
    );
  }

  const character = post.character!;
  return (
    // 배포용: 아바타 옆에 이름·시각, 그 아래 말풍선. 말풍선은 아바타 쪽 위 모서리만 덜 둥글게.
    <article
      data-post-id={post.id}
      className={`group flex gap-3 rounded-2xl px-1 py-3 md:gap-4 ${selected ? "bg-ink/[0.06]" : ""}`}
    >
      <Avatar character={character} size={44} className="mt-0.5 rounded-full" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2.5 pl-1">
          <span className="text-[13.5px] font-semibold">{character.name}</span>
          {meta}
          <span className="ml-auto">{actions}</span>
        </div>
        {editing ? (
          body
        ) : (
          (post.body || post.dice) && (
            <div className="mt-1.5 w-fit max-w-full rounded-2xl rounded-tl-md bg-wash/90 px-4 py-2.5 transition-colors group-hover:bg-wash">
              {post.body && (
                <p className="text-[15.5px] leading-[1.8] whitespace-pre-wrap text-ink">
                  <EmojiText text={post.body} />
                </p>
              )}
              {post.dice && <DiceResultView dice={post.dice} />}
            </div>
          )
        )}
      </div>
    </article>
  );
});
