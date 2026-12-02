import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getBoardPost, listBoardCategories, listBoardTags } from "@/lib/board";
import { parseIdParam } from "@/lib/params";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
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
  const post = await getBoardPost(parseIdParam((await params).id));
  if (!post) notFound();
  const [categories, tags] = await Promise.all([listBoardCategories(post.spaceId), listBoardTags(post.spaceId)]);
  if (post.authorId !== user.id) return <EmptyState>올린 사람만 고칠 수 있습니다.</EmptyState>;
  return (
    <ResetOnNavigate>
      <ActiveSpace id={post.spaceId} />
      <BoardForm
        action={updateBoardPost.bind(null, post.id)}
        initial={{
          title: post.title,
          format: post.format,
          raw: post.raw,
          speakers: post.speakers,
          category: post.category?.name ?? null,
          tags: post.tags.map((t) => t.name),
        }}
        categories={categories}
        tags={tags}
        submitLabel="저장"
        cancelHref={`/board/${post.id}`}
      />
    </ResetOnNavigate>
  );
}
