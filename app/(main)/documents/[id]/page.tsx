import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { requireItemAccess } from "@/lib/spaces";
import { getDocument, getDocumentText } from "@/lib/data";
import { listAnnotations } from "@/lib/documents";
import { parseIdParam } from "@/lib/params";
import { documentFileUrl } from "@/lib/types";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { PdfViewer } from "./pdf-viewer";
import { TextPages } from "./text-pages";
import { ActiveSpace } from "@/app/(main)/nav-links";

export default function DocumentPage({ params, searchParams }: PageProps<"/documents/[id]">) {
  return (
    <Suspense fallback={<PageShell title="">{null}</PageShell>}>
      <Viewer params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Viewer({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer("documents");
  const docId = parseIdParam((await params).id);
  await requireItemAccess(viewer, "documents", docId);
  const doc = await getDocument(docId);
  if (!doc) notFound();
  const url = documentFileUrl(doc.id);
  return (
    <PageShell
      title={<SpaceTitle kind="documents" spaceId={Promise.resolve(doc.spaceId)} />}
      description={doc.title}
      actions={
        <>
          <Link href={`/documents?s=${doc.spaceId}`} className="label-caps text-[10px] text-muted hover:text-ink">
            목록
          </Link>
          <a href={url} download={`${doc.title}.${doc.kind}`} className="label-caps text-[10px] text-muted hover:text-ink">
            내려받기
          </a>
        </>
      }
    >
      <ActiveSpace id={doc.spaceId} />
      <ReadOnlyProvider value={viewer.readOnly}>
        {doc.kind === "pdf" ? (
          <PdfViewer url={url} documentId={doc.id} meId={viewer.actorId} />
        ) : (
          <TextPages
            text={(await getDocumentText(doc.id)) ?? ""}
            documentId={doc.id}
            meId={viewer.actorId}
            initial={await listAnnotations(doc.id)}
            openMemoId={Number((await searchParams).memo) || null}
          />
        )}
      </ReadOnlyProvider>
    </PageShell>
  );
}
