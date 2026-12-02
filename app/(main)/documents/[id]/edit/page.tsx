import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDocument, getDocumentText } from "@/lib/data";
import { parseIdParam } from "@/lib/params";
import { secretPostsEnabled } from "@/lib/secret";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { DocumentEditForm } from "../../document-edit-form";
import { ActiveSpace } from "@/app/(main)/nav-links";

export default function EditDocumentPage({ params }: PageProps<"/documents/[id]/edit">) {
  return (
    <PageShell title="Edit Document">
      <Suspense fallback={null}>
        <Form params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const doc = await getDocument(parseIdParam((await params).id));
  if (!doc) notFound();
  if (doc.uploaderId !== user.id) return <EmptyState>올린 사람만 고칠 수 있습니다.</EmptyState>;
  // txt 문서(글쓰기로 올린 글 포함)는 내용도 고친다
  const body = doc.kind === "txt" ? ((await getDocumentText(doc.id)) ?? "") : null;
  return (
    <ResetOnNavigate>
      <ActiveSpace id={doc.spaceId} />
      <SecretEnabledProvider value={await secretPostsEnabled()}>
        <DocumentEditForm doc={doc} body={body} />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
