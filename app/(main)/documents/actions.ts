"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { checkSpace } from "@/lib/spaces";
import { readLogIds, setLinkedLogs } from "@/lib/log-links";
import { readSecretForm } from "@/lib/secret";
import { readThumbForm, saveThumb } from "@/lib/thumbs";
import { DOCUMENT_MAX_BYTES, DOCUMENT_TITLE_MAX, type DocumentKind } from "@/lib/types";

export type DocumentFormState = { error?: string; ok?: number };

/** spaceId: 올릴 문서 게시판 (목록 화면이 bind 로 넘긴다) */
export async function addDocument(rawSpaceId: number, _prev: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("documents", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "PDF · txt · HTML 파일을 고르세요." };
  // HTML 과 같이 올리는 CSS (없어도 된다)
  const cssFile = form.get("css");
  const css = cssFile instanceof File && cssFile.size > 0 ? cssFile : null;
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  if (file.size + (css?.size ?? 0) > DOCUMENT_MAX_BYTES) return { error: `파일은 ${DOCUMENT_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };

  // 제목을 비우면 파일 이름(.pdf·.txt·.html 뺀)을 쓴다.
  const title = (String(form.get("title") ?? "").trim() || file.name.replace(/\.(pdf|txt|html?)$/i, "").trim())
    .replace(/\s+/g, " ")
    .slice(0, DOCUMENT_TITLE_MAX) || "무제";

  let raw = Buffer.from(await file.arrayBuffer());
  // PDF 는 확장자 대신 파일 시그니처로 판별한다. 아니면 txt·html 로 보고 UTF-8 로 바꿔 저장한다.
  let kind: DocumentKind = "pdf";
  if (raw.toString("ascii", 0, 5) !== "%PDF-") {
    kind = /\.html?$/i.test(file.name) ? "html" : "txt";
    if (kind === "txt" && !/\.txt$/i.test(file.name)) return { error: "PDF · txt · HTML 파일만 올릴 수 있습니다." };
    let text = decodeText(raw);
    if (text === null) return { error: "글자로 읽을 수 없는 파일입니다." };
    if (css) {
      if (kind !== "html") return { error: "CSS 는 HTML 파일과 같이 올릴 때만 쓸 수 있습니다." };
      const style = decodeText(Buffer.from(await css.arrayBuffer()));
      if (style === null) return { error: "CSS 를 글자로 읽을 수 없습니다." };
      text = embedCss(text, style, css.name);
    }
    raw = Buffer.from(text, "utf8");
    if (raw.length > DOCUMENT_MAX_BYTES) return { error: `파일은 ${DOCUMENT_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  } else if (css) return { error: "CSS 는 HTML 파일과 같이 올릴 때만 쓸 수 있습니다." };

  const t = await readThumbForm(form, "document", { spaceId });
  if ("error" in t) return { error: t.error };
  await insertDocument({ spaceId, userId: user.id, title, raw, kind, secret: s, thumb: t.image });
  refresh();
  return { ok: Date.now() };
}

/** 직접 쓴 글을 txt 문서로, 직접 적은 코드(format=html)를 HTML 문서로 올리고 그 문서를 연다. spaceId: 올릴 문서 게시판 (목록 화면이 bind 로 넘긴다) */
export async function writeDocument(rawSpaceId: number, _prev: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("documents", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const body = String(form.get("body") ?? "").replace(/\r\n?/g, "\n").trimEnd();
  if (!body.trim()) return { error: "내용을 적어 주세요." };
  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ").slice(0, DOCUMENT_TITLE_MAX);
  if (!title) return { error: "제목을 적어 주세요." };
  const kind: DocumentKind = form.get("format") === "html" ? "html" : "txt";
  const raw = Buffer.from(body, "utf8");
  if (raw.length > DOCUMENT_MAX_BYTES) return { error: "글이 너무 깁니다." };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const t = await readThumbForm(form, "document", { spaceId });
  if ("error" in t) return { error: t.error };

  const id = await insertDocument({ spaceId, userId: user.id, title, raw, kind, secret: s, thumb: t.image });
  redirect(`/documents/${id}`);
}

/** 문서와 (있으면) 섬네일을 함께 넣는다 */
async function insertDocument(d: {
  spaceId: number;
  userId: number;
  title: string;
  raw: Buffer;
  kind: DocumentKind;
  secret: { secret: boolean | undefined; password: string | null | undefined };
  thumb: Buffer | null;
}) {
  return sql.begin(async (tx) => {
    const [row] = await tx<{ id: number }[]>`
      insert into documents (space_id, uploaded_by, title, file, size, kind, secret, secret_password)
      values (${d.spaceId}, ${d.userId}, ${d.title}, ${d.raw}, ${d.raw.length}, ${d.kind}, ${d.secret.secret ?? false}, ${d.secret.password ?? null})
      returning id`;
    await saveThumb(tx, "document", row.id, d.thumb);
    return row.id;
  });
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

/**
 * 같이 올린 CSS 를 HTML 안의 <style> 로 넣어 한 파일로 만든다.
 * 그 CSS 를 부르던 <link rel="stylesheet" href="…/이름.css"> 가 있으면 그 자리에 넣어 원래 순서를 지키고,
 * 없으면 </head> 앞(없으면 맨 앞)에 넣는다.
 */
function embedCss(html: string, css: string, cssName: string) {
  const style = `<style>\n${css.replace(/<\/style/gi, "<\\/style")}\n</style>`;
  const name = cssName.toLowerCase();
  let replaced = false;
  const out = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (replaced || !/rel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
    const href = /href\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
    if (!href || href.split(/[?#]/)[0].split("/").pop()?.toLowerCase() !== name) return tag;
    replaced = true;
    return style;
  });
  if (replaced) return out;
  const head = /<\/head\s*>/i.exec(html);
  return head ? html.slice(0, head.index) + style + html.slice(head.index) : style + html;
}

/** 제목·비밀글·이은 로그, txt·HTML 문서면 내용도 고친다. 올린 사람만 가능. 저장하면 그 문서를 연다. */
export async function updateDocument(id: number, _prev: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ");
  if (!title) return { error: "제목을 적어 주세요." };
  if (title.length > DOCUMENT_TITLE_MAX) return { error: `제목은 ${DOCUMENT_TITLE_MAX}자까지 쓸 수 있습니다.` };
  // 내용 칸은 txt·HTML 문서의 수정 화면에만 있다
  let raw: Buffer | null = null;
  if (form.has("body")) {
    const body = String(form.get("body") ?? "").replace(/\r\n?/g, "\n").trimEnd();
    if (!body.trim()) return { error: "내용을 적어 주세요." };
    raw = Buffer.from(body, "utf8");
    if (raw.length > DOCUMENT_MAX_BYTES) return { error: "글이 너무 깁니다." };
  }
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const t = await readThumbForm(form, "document", { postId: id });
  if ("error" in t) return { error: t.error };

  const error = await sql.begin(async (tx) => {
    const [doc] = await tx<{ kind: DocumentKind }[]>`
      select kind from documents where id = ${id} and uploaded_by = ${user.id} for update`;
    if (!doc) return "올린 사람만 고칠 수 있습니다.";
    if (raw && doc.kind === "pdf") return "PDF 는 내용을 고칠 수 없습니다.";
    await tx`
      update documents set title = ${title},
        ${raw ? tx`file = ${raw}, size = ${raw.length},` : tx``}
        secret = ${s.secret ?? tx`secret`}, secret_password = ${s.password === undefined ? tx`secret_password` : s.password}
      where id = ${id}`;
    // 비밀번호가 바뀌었으면 전에 맞힌 사람도 다시 입력해야 한다
    if (s.password !== undefined) await tx`delete from secret_unlocks where kind = 'document' and post_id = ${id}`;
    await saveThumb(tx, "document", id, t.image);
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
