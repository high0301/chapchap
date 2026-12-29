import "server-only";
import { sql } from "./db";
import { HttpError } from "./http";
import { notifyMemoComment } from "./push";
import { reactionsOf, toggleReaction } from "./reactions";
import {
  DOCUMENT_MEMO_MAX_LENGTH,
  isReactionKey,
  type DocumentAnnotations,
  type DocumentBookmark,
  type DocumentKind,
  type DocumentMemo,
  type DocumentMemoComment,
  type Reacted,
} from "./types";

// PDF 책갈피·메모. 문서를 보는 사람 모두가 함께 보고, 메모는 적은 사람만 고치거나 지운다.
// 메모에는 누구나 댓글을 달 수 있고, 댓글도 적은 사람만 지운다.
// 바꾸는 요청은 모두 바뀐 뒤의 전체 목록을 돌려줘서 클라이언트가 그대로 갈아 끼운다.

export async function listAnnotations(documentId: number): Promise<DocumentAnnotations> {
  const [bookmarks, memos, comments] = await Promise.all([
    sql<DocumentBookmark[]>`
      select b.page, b.created_by as "createdById", u.display_name as "createdByName", to_char(b.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt"
      from document_bookmarks b left join users u on u.id = b.created_by
      where b.document_id = ${documentId} order by b.page`,
    sql<Omit<DocumentMemo, "comments">[]>`
      select m.id, m.page, m.x, m.y, m.body, m.author_id as "authorId", u.display_name as "authorName",
             to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt", to_char(m.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt",
             ${reactionsOf("document_memo_id", "m")} as reactions
      from document_memos m left join users u on u.id = m.author_id
      where m.document_id = ${documentId} order by m.page, m.y, m.x, m.id`,
    sql<(Reacted<DocumentMemoComment> & { memoId: number })[]>`
      select c.id, c.memo_id as "memoId", c.body, c.author_id as "authorId", u.display_name as "authorName",
             to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
             ${reactionsOf("document_memo_comment_id", "c")} as reactions
      from document_memo_comments c
      join document_memos m on m.id = c.memo_id
      left join users u on u.id = c.author_id
      where m.document_id = ${documentId} order by c.id`,
  ]);
  const byMemo = new Map<number, Reacted<DocumentMemoComment>[]>();
  for (const { memoId, ...c } of comments) {
    const list = byMemo.get(memoId);
    if (list) list.push(c);
    else byMemo.set(memoId, [c]);
  }
  return { bookmarks, memos: memos.map((m) => ({ ...m, comments: byMemo.get(m.id) ?? [] })) };
}

async function assertDocument(documentId: number) {
  const [row] = await sql`select 1 from documents where id = ${documentId}`;
  if (!row) throw new HttpError(404, "문서를 찾을 수 없습니다.");
}

export function validatePage(value: unknown) {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 100000) throw new HttpError(400, "쪽 번호가 올바르지 않습니다.");
  return n;
}

function validateRatio(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new HttpError(400, "메모 위치가 올바르지 않습니다.");
  return Math.min(1, Math.max(0, value));
}

export function validateMemoBody(value: unknown) {
  const body = typeof value === "string" ? value.trim() : "";
  if (!body) throw new HttpError(400, "메모 내용을 적어 주세요.");
  if (body.length > DOCUMENT_MEMO_MAX_LENGTH) throw new HttpError(400, `메모는 ${DOCUMENT_MEMO_MAX_LENGTH}자 이하로 적어 주세요.`);
  return body;
}

export async function addBookmark(userId: number, documentId: number, page: number) {
  await assertDocument(documentId);
  await sql`insert into document_bookmarks (document_id, page, created_by) values (${documentId}, ${page}, ${userId})
            on conflict do nothing`;
  return listAnnotations(documentId);
}

export async function removeBookmark(documentId: number, page: number) {
  await sql`delete from document_bookmarks where document_id = ${documentId} and page = ${page}`;
  return listAnnotations(documentId);
}

export async function addMemo(userId: number, documentId: number, input: Record<string, unknown>) {
  await assertDocument(documentId);
  const page = validatePage(input.page);
  const x = validateRatio(input.x);
  const y = validateRatio(input.y);
  const body = validateMemoBody(input.body);
  const [row] = await sql<{ id: number }[]>`
    insert into document_memos (document_id, page, x, y, body, author_id)
    values (${documentId}, ${page}, ${x}, ${y}, ${body}, ${userId}) returning id`;
  return { id: row.id, ...(await listAnnotations(documentId)) };
}

/** 내용을 고치거나 자리를 옮긴다. 적은 사람만 */
export async function updateMemo(userId: number, documentId: number, memoId: number, input: Record<string, unknown>) {
  const body = input.body === undefined ? null : validateMemoBody(input.body);
  const page = input.page === undefined ? null : validatePage(input.page);
  const x = input.x === undefined ? null : validateRatio(input.x);
  const y = input.y === undefined ? null : validateRatio(input.y);
  const r = await sql`
    update document_memos set body = coalesce(${body}, body), page = coalesce(${page}, page), x = coalesce(${x}, x), y = coalesce(${y}, y),
      -- 자리만 옮긴 건 "고침" 으로 치지 않는다 (오른쪽의 body 는 고치기 전 값)
      updated_at = case when ${body}::text is not null and ${body}::text <> body then now() else updated_at end
    where id = ${memoId} and document_id = ${documentId} and author_id = ${userId}`;
  if (r.count === 0) throw new HttpError(403, "적은 사람만 고칠 수 있습니다.");
  return listAnnotations(documentId);
}

export async function deleteMemo(userId: number, documentId: number, memoId: number) {
  const r = await sql`delete from document_memos where id = ${memoId} and document_id = ${documentId} and author_id = ${userId}`;
  if (r.count === 0) throw new HttpError(403, "적은 사람만 지울 수 있습니다.");
  return listAnnotations(documentId);
}

/**
 * 메모에 댓글 달기. 알림 보내는 함수를 함께 돌려주고, 푸시는 호출부에서 응답 후에 보낸다.
 */
export async function addComment(userId: number, documentId: number, memoId: number, input: Record<string, unknown>) {
  const body = validateMemoBody(input.body);
  const [memo] = await sql<{ page: number; title: string; kind: DocumentKind }[]>`
    select m.page, d.title, d.kind from document_memos m join documents d on d.id = m.document_id
    where m.id = ${memoId} and m.document_id = ${documentId}`;
  if (!memo) throw new HttpError(404, "메모를 찾을 수 없습니다.");
  const [row] = await sql<{ id: number }[]>`
    insert into document_memo_comments (memo_id, author_id, body) values (${memoId}, ${userId}, ${body}) returning id`;
  const notify = () =>
    notifyMemoComment({
      userId,
      documentId,
      memoId,
      commentId: row.id,
      place: memo.kind === "pdf" ? `${memo.page}쪽` : memo.kind === "txt" ? `${memo.page}번째 줄` : "본문",
      title: memo.title,
      body,
    });
  return { annotations: await listAnnotations(documentId), notify };
}

export async function deleteComment(userId: number, documentId: number, memoId: number, commentId: number) {
  const r = await sql`
    delete from document_memo_comments c using document_memos m
    where c.id = ${commentId} and c.memo_id = ${memoId} and c.author_id = ${userId}
      and m.id = c.memo_id and m.document_id = ${documentId}`;
  if (r.count === 0) throw new HttpError(403, "적은 사람만 지울 수 있습니다.");
  return listAnnotations(documentId);
}

/** 메모나 메모 댓글에 이모지 반응을 달거나 뺀다 { kind: "memo" | "memoComment", id, key }. 누구나 */
export async function toggleMemoReaction(userId: number, documentId: number, input: Record<string, unknown>) {
  const { kind, id, key } = input;
  if ((kind !== "memo" && kind !== "memoComment") || !Number.isInteger(id) || !isReactionKey(key))
    throw new HttpError(400, "잘못된 요청입니다.");
  const targetId = id as number;
  const [found] =
    kind === "memo"
      ? await sql`select 1 from document_memos where id = ${targetId} and document_id = ${documentId}`
      : await sql`
          select 1 from document_memo_comments c join document_memos m on m.id = c.memo_id
          where c.id = ${targetId} and m.document_id = ${documentId}`;
  if (!found) throw new HttpError(404, "메모를 찾을 수 없습니다.");
  await toggleReaction(sql, userId, kind === "memo" ? "document_memo_id" : "document_memo_comment_id", targetId, key);
  return listAnnotations(documentId);
}
