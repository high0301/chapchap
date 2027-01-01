import { createHash } from "node:crypto";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { requireItemAccess } from "@/lib/spaces";
import { getDocument, getDocumentText } from "@/lib/data";
import { listAnnotations } from "@/lib/documents";
import { linkedLogsFor } from "@/lib/log-links";
import { parseIdParam } from "@/lib/params";
import { canReadPost, getSecretInfo } from "@/lib/secret";
import { documentFileUrl } from "@/lib/types";
import { LinkedLogs } from "@/app/components/linked-logs";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { SecretGate } from "@/app/components/secret";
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
  const id = parseIdParam((await params).id);
  await requireItemAccess(viewer, "documents", id);
  // 읽을 수 없는 비밀 문서면 내용을 불러오지 않는다
  if (!(await canReadPost("document", id))) {
    const [info, locked] = await Promise.all([getSecretInfo("document", id), getDocument(id)]);
    if (!locked) notFound();
    return (
      <PageShell title={<SpaceTitle kind="documents" spaceId={Promise.resolve(locked.spaceId)} />}>
        <ActiveSpace id={locked.spaceId} />
        <SecretGate kind="document" id={id} hasPassword={!!info?.hasPassword} backHref={`/documents?s=${locked.spaceId}`} />
      </PageShell>
    );
  }
  const doc = await getDocument(id);
  if (!doc) notFound();
  const url = documentFileUrl(doc.id);
  const text = doc.kind === "pdf" ? "" : ((await getDocumentText(doc.id)) ?? "");
  const logs = await linkedLogsFor(viewer, "document", doc.id);
  return (
    <PageShell
      title={<SpaceTitle kind="documents" spaceId={Promise.resolve(doc.spaceId)} />}
      description={doc.title}
      actions={
        <>
          <Link href={`/documents?s=${doc.spaceId}`} className="label-caps text-[10px] text-muted hover:text-ink">
            목록
          </Link>
          {viewer.kind === "member" && doc.uploaderId === viewer.user.id && (
            <Link href={`/documents/${doc.id}/edit`} className="label-caps text-[10px] text-muted hover:text-ink">
              수정
            </Link>
          )}
          <a href={url} download={`${doc.title}.${doc.kind}`} className="label-caps text-[10px] text-muted hover:text-ink">
            내려받기
          </a>
        </>
      }
    >
      <ActiveSpace id={doc.spaceId} />
      <LinkedLogs logs={logs} className="mb-6" />
      <ReadOnlyProvider value={viewer.readOnly}>
        {doc.kind === "pdf" ? (
          <PdfViewer url={url} documentId={doc.id} meId={viewer.actorId} />
        ) : (
          <TextPages
            text={doc.kind === "html" ? "" : text}
            // 내용을 고치면 주소가 바뀌어 iframe 이 새로 읽는다
            htmlSrc={doc.kind === "html" ? `${url}?view=${createHash("sha256").update(text).digest("hex").slice(0, 12)}` : null}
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
