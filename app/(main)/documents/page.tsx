import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { listDocuments } from "@/lib/data";
import { EmptyState } from "@/app/components/empty-state";
import { maskSecret, SECRET_TITLE, secretPostsEnabled } from "@/lib/secret";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { resolveViewerSpace } from "@/lib/spaces";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { DocumentBoard } from "./document-board";

export default function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  return (
    <PageShell
      title={<SpaceTitle kind="documents" searchParams={searchParams} />}
      description="PDF·txt·HTML 을 올려 두고 내용을 확인할 수 있습니다."
    >
      <Suspense fallback={<BoardSkeleton />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("documents");
  const space = await resolveViewerSpace(viewer, "documents", (await searchParams).s);
  if (!space) return <EmptyState>문서 게시판이 없습니다. Settings 의 메뉴에서 만들 수 있습니다.</EmptyState>;
  const docs = await maskSecret("document", await listDocuments(space.id), () => ({ title: SECRET_TITLE }));
  return (
    <ResetOnNavigate>
      <ReadOnlyProvider value={viewer.readOnly}>
        <SecretEnabledProvider value={await secretPostsEnabled()}>
          <DocumentBoard key={space.id} spaceId={space.id} docs={docs} meId={viewer.actorId} />
        </SecretEnabledProvider>
      </ReadOnlyProvider>
    </ResetOnNavigate>
  );
}

function BoardSkeleton() {
  return (
    <>
      <div className="h-[118px] box-soft" />
      <ul className="mt-10">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-14 rounded-lg bg-wash/60" />
        ))}
      </ul>
    </>
  );
}
