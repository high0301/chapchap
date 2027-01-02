import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { parseIdParam } from "@/lib/params";
import { getSecretInfo, secretPostsEnabled } from "@/lib/secret";
import { getWorldPost, listWorldCategories, listWorldPostRefs, listWorldRealms, listWorldTags, listWorldTemplates } from "@/lib/world";
import { EmptyState } from "@/app/components/empty-state";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { updateWorldPost } from "../../actions";
import { WorldForm } from "../../world-form";
import { ActiveSpace } from "@/app/(main)/nav-links";

export default function EditWorldPostPage({ params }: PageProps<"/world/[id]/edit">) {
  return (
    <PageShell title="Edit World">
      <Suspense fallback={null}>
        <Form params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const post = await getWorldPost(parseIdParam((await params).id));
  if (!post) notFound();
  const [categories, tags, templates, realms, posts] = await Promise.all([
    listWorldCategories(post.spaceId),
    listWorldTags(post.spaceId),
    listWorldTemplates(post.spaceId),
    listWorldRealms(post.spaceId),
    listWorldPostRefs(post.spaceId),
  ]);
  if (post.authorId !== user.id) return <EmptyState>올린 사람만 고칠 수 있습니다.</EmptyState>;
  const [secret, thumb] = await Promise.all([getSecretInfo("world", post.id), thumbFieldOf("world", { postId: post.id })]);
  return (
    <ResetOnNavigate>
      <ActiveSpace id={post.spaceId} />
      <SecretEnabledProvider value={await secretPostsEnabled()}>
        <WorldForm
          action={updateWorldPost.bind(null, post.id)}
          spaceId={post.spaceId}
          initial={{
            title: post.title,
            category: post.category?.name ?? null,
            realm: post.realm?.name ?? null,
            importance: post.importance,
            tags: post.tags.map((t) => t.name),
            fields: post.fields,
            links: post.links,
            secret: post.secret,
            hasPassword: secret?.hasPassword,
          }}
          categories={categories}
          tags={tags}
          templates={templates}
          realms={realms}
          posts={posts.filter((p) => p.id !== post.id)}
          submitLabel="저장"
          cancelHref={`/world/${post.id}`}
          thumb={thumb}
        />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
