import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getBoardPost, listBoardCategories, listBoardTags } from "@/lib/board";
import { listLinkedLogs, logPickerOptions } from "@/lib/log-links";
import { parseIdParam } from "@/lib/params";
import { getSecretInfo, secretPostsEnabled } from "@/lib/secret";
import { EmptyState } from "@/app/components/empty-state";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { StickySectionBar } from "@/app/components/section-nav";
import { boardFormSections } from "../../form-sections";
import { updateBoardPost } from "../../actions";
import { BoardForm } from "../../board-form";
import { ActiveSpace } from "@/app/(main)/nav-links";

export default function EditBoardPostPage({ params }: PageProps<"/board/[id]/edit">) {
  return (
    <PageShell title="Edit Post">
      <Suspense fallback={null}>
        <Form params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = parseIdParam((await params).id);
  const [post, logOptions, linked] = await Promise.all([
    getBoardPost(id),
    logPickerOptions(),
    listLinkedLogs("board", id),
  ]);
  if (!post) notFound();
  const [categories, tags] = await Promise.all([listBoardCategories(post.spaceId), listBoardTags(post.spaceId)]);
  if (post.authorId !== user.id) return <EmptyState>올린 사람만 고칠 수 있습니다.</EmptyState>;
  const [secret, secretEnabled, thumb] = await Promise.all([
    getSecretInfo("board", post.id),
    secretPostsEnabled(),
    thumbFieldOf("board", { postId: post.id }),
  ]);
  return (
    <ResetOnNavigate>
      <ActiveSpace id={post.spaceId} />
      {/* 폼이 길어서 칸 이동 탭을 스크롤 영역 위에 붙여 둔다 */}
      <StickySectionBar sections={boardFormSections({ secret: secretEnabled, thumb: !!thumb })} />
      <SecretEnabledProvider value={secretEnabled}>
        <BoardForm
          action={updateBoardPost.bind(null, post.id)}
          initial={{
            title: post.title,
            format: post.format,
            raw: post.raw,
            speakers: post.speakers,
            category: post.category?.name ?? null,
            tags: post.tags.map((t) => t.name),
            links: post.links,
            logs: linked.map((l) => l.id),
            secret: post.secret,
            hasPassword: secret?.hasPassword,
          }}
          categories={categories}
          tags={tags}
          logOptions={logOptions}
          submitLabel="저장"
          cancelHref={`/board/${post.id}`}
          thumb={thumb}
        />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
