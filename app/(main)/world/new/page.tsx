import { Suspense } from "react";
import { notFound } from "next/navigation";
import { resolveSpace } from "@/lib/spaces";
import { requireUser } from "@/lib/auth";
import { listWorldCategories, listWorldPostRefs, listWorldRealms, listWorldTags, listWorldTemplates } from "@/lib/world";
import { secretPostsEnabled } from "@/lib/secret";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { createWorldPost } from "../actions";
import { WorldForm } from "../world-form";

export default function NewWorldPostPage({ searchParams }: PageProps<"/world/new">) {
  return (
    <PageShell title="New World">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  // ?s= 의 게시판에 올린다 (없으면 기본 월드)
  const space = await resolveSpace("world", (await searchParams).s);
  if (!space) notFound();
  const [categories, tags, templates, realms, posts, thumb] = await Promise.all([
    listWorldCategories(space.id),
    listWorldTags(space.id),
    listWorldTemplates(space.id),
    listWorldRealms(space.id),
    listWorldPostRefs(space.id),
    thumbFieldOf("world", { spaceId: space.id }),
  ]);
  return (
    <ResetOnNavigate>
      <SecretEnabledProvider value={await secretPostsEnabled()}>
        <WorldForm
          action={createWorldPost.bind(null, space.id)}
          spaceId={space.id}
          initial={{ title: "", category: null, realm: null, importance: 1, tags: [], fields: [], links: [] }}
          categories={categories}
          tags={tags}
          templates={templates}
          realms={realms}
          posts={posts}
          submitLabel="올리기"
          cancelHref={`/world?s=${space.id}`}
          thumb={thumb}
        />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
