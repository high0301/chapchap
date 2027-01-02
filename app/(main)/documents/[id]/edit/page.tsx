import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDocument, getDocumentText } from "@/lib/data";
import { listLinkedLogs, logPickerOptions } from "@/lib/log-links";
import { parseIdParam } from "@/lib/params";
import { secretPostsEnabled } from "@/lib/secret";
import { EmptyState } from "@/app/components/empty-state";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { StickySectionBar } from "@/app/components/section-nav";
import { documentFormSections } from "../../form-sections";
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
  // txt·HTML 문서(글쓰기로 올린 글 포함)는 내용도 고친다
  const [body, logOptions, linked, secret, thumb] = await Promise.all([
    doc.kind !== "pdf" ? getDocumentText(doc.id).then((t) => t ?? "") : null,
    logPickerOptions(),
    listLinkedLogs("document", doc.id),
    secretPostsEnabled(),
    thumbFieldOf("document", { postId: doc.id }),
  ]);
  return (
    <ResetOnNavigate>
      <ActiveSpace id={doc.spaceId} />
      {/* 폼이 길어서 칸 이동 탭을 스크롤 영역 위에 붙여 둔다 */}
      <StickySectionBar sections={documentFormSections({ body: body !== null, secret, thumb: !!thumb })} />
      <SecretEnabledProvider value={secret}>
        <DocumentEditForm doc={doc} body={body} logOptions={logOptions} initialLogs={linked.map((l) => l.id)} thumb={thumb} />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
