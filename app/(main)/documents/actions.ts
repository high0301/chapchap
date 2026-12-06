"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { checkSpace } from "@/lib/spaces";
import { readLogIds, setLinkedLogs } from "@/lib/log-links";
import { readSecretForm } from "@/lib/secret";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TITLE_MAX } from "@/lib/types";

export type DocumentFormState = { error?: string; ok?: number };

/** spaceId: 올릴 문서 게시판 (목록 화면이 bind 로 넘긴다) */
export async function addDocument(rawSpaceId: number, _prev: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("documents", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "PDF 나 txt 파일을 고르세요." };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  if (file.size > DOCUMENT_MAX_BYTES) return { error: `파일은 ${DOCUMENT_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };

  // 제목을 비우면 파일 이름(.pdf·.txt 뺀)을 쓴다.
  const title = (String(form.get("title") ?? "").trim() || file.name.replace(/\.(pdf|txt)$/i, "").trim())
    .replace(/\s+/g, " ")
    .slice(0, DOCUMENT_TITLE_MAX) || "무제";

  let raw = Buffer.from(await file.arrayBuffer());
  // PDF 는 확장자 대신 파일 시그니처로 판별한다. 아니면 txt 로 보고 UTF-8 로 바꿔 저장한다.
  if (raw.toString("ascii", 0, 5) !== "%PDF-") {
    if (!/\.txt$/i.test(file.name)) return { error: "PDF 나 txt 파일만 올릴 수 있습니다." };
    const text = decodeText(raw);
    if (text === null) return { error: "글자로 읽을 수 없는 파일입니다." };
    raw = Buffer.from(text, "utf8");
  }

  await sql`
    insert into documents (space_id, uploaded_by, title, file, size, secret, secret_password)
    values (${spaceId}, ${user.id}, ${title}, ${raw}, ${raw.length}, ${s.secret ?? false}, ${s.password ?? null})`;
  refresh();
  return { ok: Date.now() };
}

/** 직접 쓴 글을 txt 문서로 올리고 그 문서를 연다. spaceId: 올릴 문서 게시판 (목록 화면이 bind 로 넘긴다) */
export async function writeDocument(rawSpaceId: number, _prev: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("documents", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const body = String(form.get("body") ?? "").replace(/\r\n?/g, "\n").trimEnd();
  if (!body.trim()) return { error: "내용을 적어 주세요." };
  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ").slice(0, DOCUMENT_TITLE_MAX);
  if (!title) return { error: "제목을 적어 주세요." };
  const raw = Buffer.from(body, "utf8");
  if (raw.length > DOCUMENT_MAX_BYTES) return { error: "글이 너무 깁니다." };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };

  const [row] = await sql<{ id: number }[]>`
    insert into documents (space_id, uploaded_by, title, file, size, secret, secret_password)
    values (${spaceId}, ${user.id}, ${title}, ${raw}, ${raw.length}, ${s.secret ?? false}, ${s.password ?? null}) returning id`;
  redirect(`/documents/${row.id}`);
}

/** UTF-8 로 읽고, 안 되면 한글 윈도우 메모장 기본값인 EUC-KR(CP949) 로 읽는다. 바이너리면 null */
function decodeText(raw: Buffer): string | null {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw); // 앞의 BOM 은 알아서 뺀다
  } catch {
    text = new TextDecoder("euc-kr").decode(raw);
  }
  return text.includes("\0") ? null : text;
}

/** 제목·비밀글·이은 로그, txt 문서면 내용도 고친다. 올린 사람만 가능. 저장하면 그 문서를 연다. */
export async function updateDocument(id: number, _prev: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ");
  if (!title) return { error: "제목을 적어 주세요." };
  if (title.length > DOCUMENT_TITLE_MAX) return { error: `제목은 ${DOCUMENT_TITLE_MAX}자까지 쓸 수 있습니다.` };
  // 내용 칸은 txt 문서의 수정 화면에만 있다
  let raw: Buffer | null = null;
  if (form.has("body")) {
    const body = String(form.get("body") ?? "").replace(/\r\n?/g, "\n").trimEnd();
    if (!body.trim()) return { error: "내용을 적어 주세요." };
    raw = Buffer.from(body, "utf8");
    if (raw.length > DOCUMENT_MAX_BYTES) return { error: "글이 너무 깁니다." };
  }
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };

  const error = await sql.begin(async (tx) => {
    const [doc] = await tx<{ pdf: boolean }[]>`
      select substring(file from 1 for 5) = '%PDF-'::bytea as pdf from documents
      where id = ${id} and uploaded_by = ${user.id} for update`;
    if (!doc) return "올린 사람만 고칠 수 있습니다.";
    if (raw && doc.pdf) return "PDF 는 내용을 고칠 수 없습니다.";
    await tx`
      update documents set title = ${title},
        ${raw ? tx`file = ${raw}, size = ${raw.length},` : tx``}
        secret = ${s.secret ?? tx`secret`}, secret_password = ${s.password === undefined ? tx`secret_password` : s.password}
      where id = ${id}`;
    // 비밀번호가 바뀌었으면 전에 맞힌 사람도 다시 입력해야 한다
    if (s.password !== undefined) await tx`delete from secret_unlocks where kind = 'document' and post_id = ${id}`;
    await setLinkedLogs(tx, "document", id, readLogIds(form.getAll("logs")));
    return null;
  });
  if (error) return { error };
  redirect(`/documents/${id}`);
}

/** 삭제는 올린 사람만 가능 */
export async function deleteDocument(id: number): Promise<DocumentFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = await sql`delete from documents where id = ${id} and uploaded_by = ${user.id}`;
  if (r.count === 0) return { error: "올린 사람만 삭제할 수 있습니다." };
  refresh();
  return { ok: Date.now() };
}
