import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { requireItemAccess } from "@/lib/spaces";
import { getBoardPost, listBoardComments, listBoardMemos } from "@/lib/board";
import { linkText } from "@/lib/board-links";
import { linkedLogsFor } from "@/lib/log-links";
import { CHAT_FORMATS, parseChat, resolveSpeakers, speakersOf } from "@/lib/chat-parse";
import { parseIdParam } from "@/lib/params";
import { canReadPost, getSecretInfo } from "@/lib/secret";
import { dayKey } from "@/lib/time";
import { ButtonLink, buttonClass } from "@/app/components/button";
import { ExportButton } from "@/app/components/export/export-button";
import { LinkedLogs } from "@/app/components/linked-logs";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { LockMark, SecretGate } from "@/app/components/secret";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { AnnotatedChat } from "./annotated-chat";
import { BoardComments } from "./comments";
import { DeletePostButton } from "./delete-button";
import { ActiveSpace } from "@/app/(main)/nav-links";

export default function BoardPostPage({ params, searchParams }: PageProps<"/board/[id]">) {
  // 제목·목록 버튼은 이 글이 속한 게시판을 따른다
  const spaceId = params.then((p) => getBoardPost(parseIdParam(p.id))).then((p) => p?.spaceId ?? null);
  return (
    <PageShell
      title={<SpaceTitle kind="board" spaceId={spaceId} />}
      actions={
        <Suspense fallback={null}>
          <BackLink spaceId={spaceId} />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <Post params={params} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function BackLink({ spaceId }: { spaceId: Promise<number | null> }) {
  const id = await spaceId;
  return (
    <ButtonLink href={id ? `/board?s=${id}` : "/board"} variant="subtle" size="md">
      목록
    </ButtonLink>
  );
}

async function Post({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer("board");
  // 방문자는 음수 id 라 어떤 글쓴이와도 같지 않다 (수정·삭제가 보이지 않는다)
  const meId = viewer.actorId;
  const id = parseIdParam((await params).id);
  await requireItemAccess(viewer, "board", id);
  // 메모 알림을 눌러 ?memo=<id> 로 들어오면 그 메모를 열어 둔다.
  const memoParam = (await searchParams).memo;
  const openMemoId = typeof memoParam === "string" && /^\d{1,9}$/.test(memoParam) ? Number(memoParam) : null;
  // 읽을 수 없는 비밀글이면 내용을 불러오지 않는다
  if (!(await canReadPost("board", id))) {
    const [info, spaceId] = await Promise.all([getSecretInfo("board", id), getBoardPost(id).then((p) => p?.spaceId)]);
    return <SecretGate kind="board" id={id} hasPassword={!!info?.hasPassword} backHref={spaceId ? `/board?s=${spaceId}` : "/board"} />;
  }
  const [post, comments, memos, logs] = await Promise.all([
    getBoardPost(id),
    listBoardComments(id),
    listBoardMemos(id),
    linkedLogsFor(viewer, "board", id),
  ]);
  if (!post) notFound();

  const items = parseChat(post.raw, post.format);
  const speakers = resolveSpeakers(speakersOf(items), post.speakers);
  const mine = post.authorId === meId;

  return (
    <article className="mx-auto max-w-2xl">
      {/* 사이드바가 이 글의 게시판을 고른 것으로 보이게 */}
      <ActiveSpace id={post.spaceId} />
      <header className="pb-3">
        {post.category && (
          <Link href={`/board?s=${post.spaceId}&category=${post.category.id}`} className="text-xs text-muted hover:text-ink">
            {post.category.name}
          </Link>
        )}
        <h2 className="mt-1 text-xl font-semibold">
          {post.secret && <LockMark className="mr-1.5 text-muted" />}
          {post.title}
        </h2>
        {post.tags.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
            {post.tags.map((t) => (
              <li key={t.id}>
                <Link href={`/board?s=${post.spaceId}&tag=${t.id}`} className="chip px-2.5 py-0.5">
                  #{t.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {/* 배포용: 링크도 태그처럼 알약 모양으로, 링크 색으로 */}
        {post.links.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
            {post.links.map((l, i) => (
              <li key={i} className="min-w-0 max-w-full">
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  title={l.url}
                  className="link-tint inline-flex max-w-full items-center gap-1 px-2.5 py-0.5"
                >
                  <span className="truncate">{linkText(l)}</span>
                  <span aria-hidden className="shrink-0 text-[11px] opacity-60">↗</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <LinkedLogs logs={logs} className="mt-3" />
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-muted tabular-nums">
          <span>
            {dayKey(post.createdAt)} · {post.authorName ?? "알 수 없음"} · {CHAT_FORMATS.find((f) => f.value === post.format)?.label}
          </span>
          {/* 내보내기는 회원만 (방문자는 내보내기 API 를 쓸 수 없다) */}
          {(mine || !viewer.readOnly) && (
            <span className="ml-auto flex items-center gap-2">
              {!viewer.readOnly && (
                <ExportButton kind="board" ids={[post.id]} title="PDF로 내보내기" className={buttonClass({ variant: "subtle", size: "sm" })}>
                  내보내기
                </ExportButton>
              )}
              {mine && (
                <>
                  <ButtonLink href={`/board/${post.id}/edit`} size="sm" variant="subtle">
                    수정
                  </ButtonLink>
                  <DeletePostButton postId={post.id} />
                </>
              )}
            </span>
          )}
        </div>
      </header>

      <ReadOnlyProvider value={viewer.readOnly}>
        <ResetOnNavigate>
          <AnnotatedChat postId={post.id} title={post.title} items={items} speakers={speakers} initialMemos={memos} meId={meId} openMemoId={openMemoId} />
          <BoardComments postId={post.id} comments={comments} meId={meId} />
        </ResetOnNavigate>
      </ReadOnlyProvider>

      <div className="mt-10 flex justify-center">
        <ButtonLink href="/board" variant="subtle" size="md">
          목록
        </ButtonLink>
      </div>
    </article>
  );
}
