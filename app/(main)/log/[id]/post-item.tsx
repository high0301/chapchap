"use client";

import { memo, useState } from "react";
import { Avatar } from "@/app/components/avatar";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { formatDateTime, formatTime } from "@/lib/time";
import { LOG_LINKS_MAX, POST_MAX_LENGTH, type BoardLink, type CharacterImage, type Post } from "@/lib/types";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { LinkCard } from "@/app/components/link-card";
import { LinkFields } from "@/app/components/link-fields";
import { BookmarkGlyph } from "./bookmark-panel";
import { DiceResultView } from "./dice-result";
import { ScriptResultView } from "./script-result";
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
  /** 배포용: 아바타·말풍선을 오른쪽에 붙인다 */
  right?: boolean;
};

export const PostItem = memo(function PostItem({ post, mine, logId, onChanged, onBookmark, images, selected, right }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [draftLinks, setDraftLinks] = useState<BoardLink[]>([]);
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

  const keptLinks = draftLinks.filter((l) => l.url.trim());

  async function save() {
    const data = await request("PATCH", {
      body: draft,
      links: keptLinks,
      ...(images?.length && { standingImageId: look.standing ?? null, avatarImageId: look.profile ?? null }),
    });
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
        {/* 스크립트 대답이 붙은 글은 고치면 대답과 어긋나므로 지우기만 된다 */}
        {!post.script && (
        <button
          onClick={() => {
            setDraft(post.body);
            setDraftLinks(post.links.length ? post.links : [{ label: "", url: "" }]);
            setLook({ standing: post.standingImageId ?? undefined, profile: post.avatarImageId ?? undefined });
            setEditing(true);
          }}
          className="hover:text-ink"
        >
          수정
        </button>
        )}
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
      <LinkFields links={draftLinks} onChange={setDraftLinks} max={LOG_LINKS_MAX} />
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="subtle" size="sm" onClick={() => setEditing(false)}>
          취소
        </Button>
        <Button variant="solid" size="sm" onClick={save} disabled={busy || (!draft.trim() && !post.dice && keptLinks.length === 0)}>
          저장
        </Button>
      </div>
    </div>
  ) : null;

  if (post.kind === "narration") {
    return (
      // 배포용: 모바일은 양옆을 대사의 수정·삭제 자리만큼 더 비워, 앞에 띄운 스탠딩이 설 자리를 남긴다.
      // 모바일 글 목록은 왼쪽 여백(pl-10)이 오른쪽(pr-5)보다 넓어서, 그 차이의 절반만큼 왼쪽으로 옮겨 화면 가운데에 맞춘다.
      <article
        data-post-id={post.id}
        className={`group relative -left-2.5 rounded-2xl px-16 py-7 md:left-0 md:px-4 ${selected ? "bg-ink/[0.06]" : ""}`}
      >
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
        {post.script && <ScriptResultView script={post.script} center />}
        {!editing && <PostLinks links={post.links} center />}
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
    // right 면 좌우를 뒤집어 아바타·말풍선이 오른쪽에 붙는다.
    // 모바일은 아바타를 이름 위에 두고, 아바타·이름·말풍선을 모두 나레이션 글과 같은 폭(화면 양끝에서 94px 안쪽)에 넣어
    // 앞에 띄운 스탠딩이 서는 양 모서리를 비운다. 글 목록의 좌우 여백(pl-10 · pr-5)이 달라서 양쪽 여백이 다르다.
    <article
      data-post-id={post.id}
      className={`group flex flex-col gap-1.5 rounded-2xl py-3 pr-[74px] pl-[54px] md:gap-4 md:px-1 ${
        right ? "items-end md:flex-row-reverse md:items-stretch" : "items-start md:flex-row md:items-stretch"
      } ${selected ? "bg-ink/[0.06]" : ""}`}
    >
      <Avatar character={character} size={44} className="mt-0.5 rounded-full" />
      <div className={`w-full min-w-0 flex-1 ${right ? "flex flex-col items-end" : ""}`}>
        <div className={`flex w-full items-baseline gap-2.5 ${right ? "flex-row-reverse pr-1" : "pl-1"}`}>
          <span className="text-[13.5px] font-semibold">{character.name}</span>
          {meta}
          <span className={right ? "mr-auto" : "ml-auto"}>{actions}</span>
        </div>
        {editing ? (
          body
        ) : (
          (post.body || post.dice) && (
            <div className={`mt-1.5 w-fit max-w-full rounded-2xl ${right ? "rounded-tr-md" : "rounded-tl-md"} bg-wash/90 px-4 py-2.5 transition-colors group-hover:bg-wash`}>
              {post.body && (
                <p className="text-[15.5px] leading-[1.8] whitespace-pre-wrap text-ink">
                  <EmojiText text={post.body} />
                </p>
              )}
              {post.dice && <DiceResultView dice={post.dice} />}
            </div>
          )
        )}
        {post.script && <ScriptResultView script={post.script} />}
        {!editing && <PostLinks links={post.links} />}
      </div>
    </article>
  );
});

/** 말풍선 아래에 붙는 링크 카드들 (월드 링크 필드와 같은 카드) */
function PostLinks({ links, center }: { links: BoardLink[]; center?: boolean }) {
  if (links.length === 0) return null;
  return (
    <ul className={`mt-3 grid max-w-[34rem] gap-2 sm:grid-cols-2 ${center ? "mx-auto" : ""}`}>
      {links.map((l, i) => (
        <li key={i} className="min-w-0">
          <LinkCard url={l.url} label={l.label} />
        </li>
      ))}
    </ul>
  );
}
