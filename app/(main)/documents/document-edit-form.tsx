"use client";

import { useActionState, useState } from "react";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { Button, ButtonLink } from "@/app/components/button";
import { FieldHint, FieldLabel, FormError } from "@/app/components/field";
import { SecretFields } from "@/app/components/secret";
import { SectionAnchor } from "@/app/components/section-nav";
import { ThumbField } from "@/app/components/thumb-field";
import { DOCUMENT_TITLE_MAX, type DocumentItem, type GalleryLogRef } from "@/lib/types";
import { LogPicker } from "../gallery/log-picker";
import { updateDocument, type DocumentFormState } from "./actions";

/** 문서 수정: 제목·비밀글·이은 로그, txt·HTML 문서면 내용(body 가 있을 때)도 */
export function DocumentEditForm({
  doc,
  body: initialBody,
  logOptions,
  initialLogs,
  thumb,
}: {
  doc: DocumentItem;
  body: string | null;
  /** 이을 수 있는 로그 (LogPicker) */
  logOptions: GalleryLogRef[];
  initialLogs: number[];
  /** 섬네일 리스트인 게시판이면 섬네일 칸을 둔다 (id 는 이미 올린 섬네일) */
  thumb?: { id: number | null };
}) {
  const [state, action, pending] = useActionState<DocumentFormState, FormData>(updateDocument.bind(null, doc.id), {});
  const [body, setBody] = useState(initialBody ?? "");
  const [logIds, setLogIds] = useState(initialLogs);
  const html = doc.kind === "html";
  return (
    <form action={action} className="max-w-3xl box-soft p-5">
      {/* 칸마다 id 를 둔다: 화면 위의 칸 이동 탭(form-sections.ts)이 찾아간다 */}
      <label id="document-title" className="block scroll-mt-16">
        <FieldLabel>제목</FieldLabel>
        <input name="title" required defaultValue={doc.title} maxLength={DOCUMENT_TITLE_MAX} className="field mt-2" />
      </label>
      {thumb && (
        <SectionAnchor id="document-thumb">
          <ThumbField className="mt-6" current={thumb.id} />
        </SectionAnchor>
      )}
      {initialBody !== null && (
        <label id="document-body" className="mt-6 block scroll-mt-16">
          <FieldLabel>내용</FieldLabel>
          <AutoTextarea
            name="body"
            required
            value={body}
            onChange={setBody}
            rows={10}
            maxHeight="70vh"
            spellCheck={!html}
            className={`mt-2 w-full rounded-lg bg-wash/40 p-3 text-sm leading-7 focus:ring-2 focus:ring-ring/30 ${html ? "font-mono text-xs leading-6" : ""}`}
          />
          <FieldHint>
            {html
              ? "HTML 코드입니다. 메모는 그려진 화면 위 자리에 붙어 있어서, 내용을 바꾸면 다른 곳에 보일 수 있습니다."
              : "메모는 줄 번호에 붙어 있어서, 줄을 넣거나 빼면 다른 줄 옆으로 옮겨 보일 수 있습니다."}
          </FieldHint>
        </label>
      )}
      <div id="document-logs" className="mt-6 scroll-mt-16">
        <FieldLabel>
          로그 <span className="tabular-nums">{logIds.length}</span>
        </FieldLabel>
        <p className="mt-1 text-xs text-muted">이 문서와 이어지는 로그를 고르면 로그 화면에서도 이 문서로 바로 갈 수 있습니다.</p>
        {logIds.map((id) => (
          <input key={id} type="hidden" name="logs" value={id} />
        ))}
        <LogPicker logs={logOptions} selected={logIds} onChange={setLogIds} />
      </div>
      <SectionAnchor id="document-secret" className="empty:hidden">
        <SecretFields className="mt-6" initialSecret={doc.secret} hasPassword={doc.hasPassword} />
      </SectionAnchor>
      <div className="mt-6 flex items-center justify-end gap-3">
        <FormError>{state.error}</FormError>
        <ButtonLink href={`/documents/${doc.id}`} variant="subtle">
          취소
        </ButtonLink>
        <Button type="submit" variant="solid" disabled={pending}>
          {pending ? "저장 중…" : "저장"}
        </Button>
      </div>
    </form>
  );
}
