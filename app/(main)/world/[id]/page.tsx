import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { requireItemAccess } from "@/lib/spaces";
import { parseIdParam } from "@/lib/params";
import { canReadPost, getSecretAccess, getSecretInfo, SECRET_TITLE } from "@/lib/secret";
import { dayKey } from "@/lib/time";
import { getWorldPost, listWorldComments, listWorldMemos } from "@/lib/world";
import { ButtonLink } from "@/app/components/button";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { LockMark, SecretGate } from "@/app/components/secret";
import { AnnotatedFields } from "./annotated-fields";
import { WorldComments } from "./comments";
import { DeletePostButton } from "./delete-button";
import { ActiveSpace } from "@/app/(main)/nav-links";

export default function WorldPostPage({ params }: PageProps<"/world/[id]">) {
  // 제목·목록 버튼은 이 글이 속한 게시판을 따른다
  const spaceId = params.then((p) => getWorldPost(parseIdParam(p.id))).then((p) => p?.spaceId ?? null);
  return (
    <PageShell
      title={<SpaceTitle kind="world" spaceId={spaceId} />}
      actions={
        <Suspense fallback={null}>
          <BackLink spaceId={spaceId} />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <Post params={params} />
      </Suspense>
    </PageShell>
  );
}

async function BackLink({ spaceId }: { spaceId: Promise<number | null> }) {
  const id = await spaceId;
  return (
    <ButtonLink href={id ? `/world?s=${id}` : "/world"} variant="subtle" size="md">
      목록
    </ButtonLink>
  );
}

async function Post({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer("world");
  // 방문자는 음수 id 라 어떤 글쓴이와도 같지 않다 (수정·삭제가 보이지 않는다)
  const meId = viewer.actorId;
  const id = parseIdParam((await params).id);
  await requireItemAccess(viewer, "world", id);
  // 읽을 수 없는 비밀글이면 내용을 불러오지 않는다
  if (!(await canReadPost("world", id))) {
    const [info, spaceId] = await Promise.all([getSecretInfo("world", id), getWorldPost(id).then((p) => p?.spaceId)]);
    return <SecretGate kind="world" id={id} hasPassword={!!info?.hasPassword} backHref={spaceId ? `/world?s=${spaceId}` : "/world"} />;
  }
  const [post, comments, memos] = await Promise.all([getWorldPost(id), listWorldComments(id), listWorldMemos(id)]);
  if (!post) notFound();
  const mine = post.authorId === meId;
  // 연결된 글 중 읽을 수 없는 비밀글은 제목을 가린다
  const { canRead } = await getSecretAccess();
  const links = post.links.map((l) => (canRead("world", l.id, !!l.secret) ? l : { ...l, title: SECRET_TITLE, label: "" }));

  return (
    <article className="mx-auto max-w-5xl">
      {/* 사이드바가 이 글의 게시판을 고른 것으로 보이게 */}
      <ActiveSpace id={post.spaceId} />
      <header className="pb-3">
        {(post.realm || post.category) && (
          <div className="flex gap-2 text-xs text-muted">
            {post.realm && (
              <Link href={`/world?s=${post.spaceId}&realm=${post.realm.id}`} className="hover:text-ink">
                {post.realm.name}
              </Link>
            )}
            {post.realm && post.category && <span aria-hidden>›</span>}
            {post.category && (
              <Link href={`/world?s=${post.spaceId}&category=${post.category.id}`} className="hover:text-ink">
                {post.category.name}
              </Link>
            )}
          </div>
        )}
        <h2 className="mt-1 text-xl font-semibold">
          {post.secret && <LockMark className="mr-1.5 text-muted" />}
          {post.title}
        </h2>
        {post.tags.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
            {post.tags.map((t) => (
              <li key={t.id}>
                <Link href={`/world?s=${post.spaceId}&tag=${t.id}`} className="chip px-2.5 py-0.5">
                  #{t.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] text-muted tabular-nums">
          <span>
            <span className="text-ink">중요도 {post.importance}</span> · {dayKey(post.createdAt)} · {post.authorName ?? "알 수 없음"}
          </span>
          {mine && (
            <span className="ml-auto flex items-center gap-2">
              <ButtonLink href={`/world/${post.id}/edit`} size="sm" variant="subtle">
                수정
              </ButtonLink>
              <DeletePostButton postId={post.id} />
            </span>
          )}
        </div>
        {links.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[12px]">
            <span className="mr-1 text-[11px] text-muted">연결된 글</span>
            {links.map((l) => (
              <Link key={l.id} href={`/world/${l.id}`} className="chip px-2.5 py-0.5">
                {l.title}
                {l.label && <span className="ml-1.5 text-muted">· {l.label}</span>}
              </Link>
            ))}
          </div>
        )}
      </header>

      <ReadOnlyProvider value={viewer.readOnly}>
        <ResetOnNavigate>
          {post.fields.length === 0 ? (
            <EmptyState compact>내용이 없습니다.</EmptyState>
          ) : (
            <AnnotatedFields postId={post.id} fields={post.fields} initialMemos={memos} meId={meId} />
          )}
          <div className="mx-auto max-w-2xl">
            <WorldComments postId={post.id} comments={comments} meId={meId} />
          </div>
        </ResetOnNavigate>
      </ReadOnlyProvider>

      <div className="mt-10 flex justify-center">
        <ButtonLink href={`/world?s=${post.spaceId}`} variant="subtle" size="md">
          목록
        </ButtonLink>
      </div>
    </article>
  );
}
