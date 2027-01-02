"use client";

import { Fragment, startTransition, useActionState, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { Spinner } from "@/app/components/spinner";
import { Button, ButtonLink } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { EmptyState } from "@/app/components/empty-state";
import { Pager } from "@/app/components/pager";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { FieldHint, FieldLabel, FormError } from "@/app/components/field";
import { useReadOnly } from "@/app/components/read-only";
import { LockMark, SecretFields } from "@/app/components/secret";
import { ThumbField } from "@/app/components/thumb-field";
import { ThumbList, ThumbRow } from "@/app/components/thumb-list";
import { cx } from "@/lib/cx";
import { clampPage, documentUploadFold, LIST_PAGE_SIZE, pageCount, pageSlice } from "@/lib/gallery-paging";
import { THUMB_FIELD } from "@/lib/list-type";
import type { ThumbColsState } from "@/lib/thumb-cols";
import { dayKey } from "@/lib/time";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TITLE_MAX, type DocumentItem } from "@/lib/types";
import { addDocument, deleteDocument, writeDocument, type DocumentFormState } from "./actions";

function formatBytes(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`;
}

export function DocumentBoard({
  spaceId,
  docs,
  meId,
  thumbs,
}: {
  spaceId: number;
  docs: DocumentItem[];
  meId: number;
  /** 섬네일 리스트 타입: 목록에 섬네일을 보이고, 올릴 때 꼭 받는다. null 이면 기본 목록 */
  thumbs: ThumbColsState | null;
}) {
  const [writing, setWriting] = useState(false);
  // 10개가 넘으면 쪽으로 나눈다. 지우거나 올려 수가 바뀌어도 범위 안의 쪽에 머문다.
  const [pageAt, setPageAt] = useState(1);
  const page = clampPage(pageAt, docs.length, LIST_PAGE_SIZE);
  const pages = pageCount(docs.length, LIST_PAGE_SIZE);
  // 방문자는 목록을 읽기만 한다: 올리기·글쓰기·삭제를 숨긴다
  const readOnly = useReadOnly();
  // 갤러리처럼 올리기 칸을 접어 둘 수 있다. 접어도 칸은 그대로 남아 고르던 파일·적던 글이 사라지지 않는다.
  // 서버에선 펼친 모양으로 그린다.
  const folded = useSyncExternalStore(documentUploadFold.subscribe, documentUploadFold.get, () => false);
  return (
    <>
      {!readOnly && (
        <>
          <div className="flex items-center gap-1 text-xs">
            {[
              { on: !writing, label: "파일 올리기", write: false },
              { on: writing, label: "글쓰기", write: true },
            ].map((t) => (
              <button
                key={t.label}
                type="button"
                aria-pressed={t.on}
                onClick={() => setWriting(t.write)}
                className={cx(
                  "rounded-full px-3 py-1 transition-colors",
                  t.on ? "bg-wash text-ink" : "text-muted hover:bg-wash/60 hover:text-ink",
                )}
              >
                {t.label}
              </button>
            ))}
            {/* 탭 줄은 그대로 두고, 아래의 칸만 접혀 들어간다 */}
            <button
              type="button"
              onClick={() => documentUploadFold.set(!folded)}
              aria-expanded={!folded}
              aria-controls="document-upload"
              className="ml-auto flex items-center gap-1.5 rounded-full px-3 py-1 text-muted transition-colors hover:bg-wash/60 hover:text-ink"
            >
              <FoldChevron folded={folded} />
              {folded ? "펼치기" : "접기"}
            </button>
          </div>
          {/* 높이를 grid 줄(1fr ↔ 0fr)로 줄여 부드럽게 접는다. 접힌 칸은 inert 로 탭 이동에서도 뺀다. */}
          <div
            id="document-upload"
            inert={folded}
            className={cx(
              "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
              folded ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
            )}
          >
            {/* 그림자가 잘리지 않게 안쪽 여백을 두고 같은 만큼 바깥으로 당긴다 */}
            <div className="-mx-3 min-h-0 overflow-hidden px-3 pt-3 pb-3">
              {writing ? <WriteForm spaceId={spaceId} thumbs={!!thumbs} /> : <UploadForm spaceId={spaceId} thumbs={!!thumbs} />}
            </div>
          </div>
        </>
      )}
      {docs.length === 0 ? (
        <EmptyState>아직 올린 문서가 없습니다.</EmptyState>
      ) : thumbs ? (
        <ThumbList state={thumbs} className={readOnly ? undefined : "mt-7"}>
          {pageSlice(docs, page, LIST_PAGE_SIZE).map((d) => (
            <DocumentRow key={d.id} doc={d} mine={!readOnly && d.uploaderId === meId} thumbs />
          ))}
        </ThumbList>
      ) : (
        <ul className={readOnly ? undefined : "mt-7"}>
          {pageSlice(docs, page, LIST_PAGE_SIZE).map((d) => (
            <DocumentRow key={d.id} doc={d} mine={!readOnly && d.uploaderId === meId} />
          ))}
        </ul>
      )}
      {pages > 1 && (
        <Pager page={page} pages={pages} total={docs.length} size={LIST_PAGE_SIZE} label="문서 쪽" onGo={setPageAt} />
      )}
    </>
  );
}

/** 접기 꺾쇠. 접히면 오른쪽을 가리킨다 (갤러리 올리기 칸과 같은 모양) */
function FoldChevron({ folded }: { folded: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={cx("size-3.5 text-muted transition-transform duration-200", folded && "-rotate-90")}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

function UploadForm({ spaceId, thumbs }: { spaceId: number; thumbs: boolean }) {
  const [state, action, pending] = useActionState<DocumentFormState, FormData>(addDocument.bind(null, spaceId), {});
  const [sizeError, setSizeError] = useState<string | null>(null);

  return (
    <form
      // action={...} 으로 넘기면 실패해도 폼이 비워져 고른 파일을 다시 골라야 한다. 성공했을 때만 칸을 새로 그려 비운다.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        // 너무 큰 파일은 서버 액션 요청 크기 제한에 먼저 걸려 액션이 통째로 실패하므로, 보내기 전에 막는다.
        const size = ["file", "css", THUMB_FIELD].flatMap((k) => data.getAll(k)).reduce((n, f) => n + (f instanceof File ? f.size : 0), 0);
        if (size > DOCUMENT_MAX_BYTES) {
          setSizeError(`파일은 ${DOCUMENT_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.`);
          return;
        }
        setSizeError(null);
        startTransition(() => action(data));
      }}
      className="flex flex-wrap items-end gap-6 box-soft p-5"
    >
      {/* 칸들을 함께 새로 그린다. 각각 같은 key 를 주면 형제끼리 key 가 겹친다 */}
      <Fragment key={state.ok}>
        <UploadFields pending={pending} />
        {thumbs && <ThumbField className="w-full" current={null} />}
        <SecretFields className="w-full" />
      </Fragment>
      <div className="flex items-center gap-3">
        <FormError>{sizeError ?? state.error}</FormError>
        <Button type="submit" variant="solid" disabled={pending} aria-busy={pending}>
          {pending && <Spinner />}
          {pending ? "올리는 중…" : "올리기"}
        </Button>
      </div>
    </form>
  );
}

function UploadFields({ pending }: { pending: boolean }) {
  const [fileName, setFileName] = useState<string | null>(null);
  // HTML 을 고르면 그 HTML 에 입힐 CSS 파일도 고를 수 있다 (없어도 된다)
  const html = !!fileName && /\.html?$/i.test(fileName);
  return (
    <>
      <FilePick
        name="file"
        required
        accept="application/pdf,.pdf,text/plain,.txt,text/html,.html,.htm"
        placeholder="+ PDF · txt · HTML"
        pending={pending}
        onPick={setFileName}
      />
      {html && <FilePick name="css" accept="text/css,.css" placeholder="+ CSS (선택)" pending={pending} />}
      <label className="block min-w-[16rem] flex-1">
        <FieldLabel>제목</FieldLabel>
        <input name="title" maxLength={DOCUMENT_TITLE_MAX} placeholder="비우면 파일 이름" className="field mt-2" />
        <FieldHint>
          {html
            ? "CSS 는 HTML 안에 넣어 한 파일로 저장합니다. 스크립트는 돌지 않습니다."
            : `PDF · txt · HTML · ${DOCUMENT_MAX_BYTES / 1024 / 1024}MB`}
        </FieldHint>
      </label>
    </>
  );
}

/** 눌러서 파일을 고르는 칸. 고른 파일 이름을 보여 준다. */
function FilePick({
  name,
  accept,
  placeholder,
  required,
  pending,
  onPick,
}: {
  name: string;
  accept: string;
  placeholder: string;
  required?: boolean;
  pending: boolean;
  onPick?: (name: string | null) => void;
}) {
  const [fileName, setFileName] = useState<string | null>(null);
  return (
    <label
      className={cx(
        "relative flex h-19 w-40 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-wash/70 px-3 text-center transition-colors hover:bg-wash",
        pending && "pointer-events-none",
      )}
    >
      <span className={`line-clamp-2 text-xs break-all ${fileName ? "text-ink" : "text-muted"}`}>{fileName ?? placeholder}</span>
      {pending && (
        <span className="absolute inset-0 flex items-center justify-center bg-paper/70">
          <Spinner className="size-5" />
        </span>
      )}
      <input
        type="file"
        name={name}
        required={required}
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0]?.name ?? null;
          setFileName(picked);
          onPick?.(picked);
        }}
      />
    </label>
  );
}

function WriteForm({ spaceId, thumbs }: { spaceId: number; thumbs: boolean }) {
  const [state, action, pending] = useActionState<DocumentFormState, FormData>(writeDocument.bind(null, spaceId), {});
  const [body, setBody] = useState("");
  // 글(txt)로 올릴지, 적은 코드를 그대로 그리는 HTML 로 올릴지
  const [format, setFormat] = useState<"txt" | "html">("txt");
  return (
    <form action={action} className="box-soft p-5">
      <label className="block">
        <FieldLabel>제목</FieldLabel>
        <input name="title" required maxLength={DOCUMENT_TITLE_MAX} className="field mt-2" />
      </label>
      {thumbs && <ThumbField className="mt-6" current={null} />}
      <div className="mt-6">
        <div className="flex items-center gap-3">
          <FieldLabel>내용</FieldLabel>
          <input type="hidden" name="format" value={format} />
          <div className="flex items-center gap-1 text-xs">
            {(["txt", "html"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={format === f}
                onClick={() => setFormat(f)}
                className={cx(
                  "rounded-full px-3 py-1 transition-colors",
                  format === f ? "bg-wash text-ink" : "text-muted hover:bg-wash/60 hover:text-ink",
                )}
              >
                {f === "txt" ? "글" : "HTML 코드"}
              </button>
            ))}
          </div>
        </div>
        <AutoTextarea
          name="body"
          required
          value={body}
          onChange={setBody}
          rows={10}
          maxHeight="70vh"
          aria-label="내용"
          spellCheck={format === "txt"}
          placeholder={format === "html" ? "<style>…</style>\n<div>…</div>" : undefined}
          className={cx(
            "mt-2 w-full rounded-lg bg-wash/40 p-3 text-sm leading-7 focus:ring-2 focus:ring-ring/30",
            format === "html" && "font-mono text-xs leading-6",
          )}
        />
        {format === "html" && (
          <FieldHint>적은 코드를 화면에 그대로 그립니다. &lt;style&gt;·인라인 style 은 먹고, 스크립트는 돌지 않습니다.</FieldHint>
        )}
      </div>
      <SecretFields className="mt-6" />
      <div className="mt-4 flex items-center justify-end gap-3">
        <FormError>{state.error}</FormError>
        <Button type="submit" variant="solid" disabled={pending} aria-busy={pending}>
          {pending && <Spinner />}
          {pending ? "올리는 중…" : "올리기"}
        </Button>
      </div>
    </form>
  );
}

function DocumentRow({ doc, mine, thumbs }: { doc: DocumentItem; mine: boolean; thumbs?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const tools = (
    <>
      {error && <p className="text-xs text-danger">{error}</p>}
      {mine && (
        <>
          <ButtonLink href={`/documents/${doc.id}/edit`} size="sm" variant="subtle">
            수정
          </ButtonLink>
          <Button size="sm" variant="subtle" onClick={() => setConfirming(true)}>
            삭제
          </Button>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        title="문서를 삭제할까요?"
        message={doc.title}
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await deleteDocument(doc.id);
            setConfirming(false);
            setError(r.error);
          })
        }
      />
    </>
  );

  if (thumbs) {
    return (
      <ThumbRow href={`/documents/${doc.id}`} item={{ ...doc, date: dayKey(doc.createdAt), authorName: doc.uploaderName }}>
        {mine && tools}
      </ThumbRow>
    );
  }
  return (
    <li className="flex items-center gap-4 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-3">
      <Link href={`/documents/${doc.id}`} className="group min-w-0 flex-1">
        <p className={cx("truncate text-sm", doc.locked && "text-muted")}>
          {doc.secret && <LockMark className="mr-1.5 text-muted" />}
          {doc.title}
        </p>
        <p className="mt-0.5 text-[11px] text-muted tabular-nums">
          {dayKey(doc.createdAt)} · {doc.uploaderName ?? "알 수 없음"} · {formatBytes(doc.size)}
        </p>
      </Link>
      {tools}
    </li>
  );
}
