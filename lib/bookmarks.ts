import "server-only";
import type { TransactionSql } from "postgres";
import { sql } from "./db";
import { getPost } from "./data";
import { HttpError } from "./http";
import { toggleReaction } from "./reactions";
import { CHANNEL } from "./realtime";
import { BOOKMARK_NOTE_MAX_LENGTH, isReactionKey } from "./types";

// 책갈피/메모가 바뀌면 그 글의 rev 를 올린다. 그러면 글과 똑같이 실시간 동기화(?since=rev)로
// 상대에게 전달되고, 클라이언트는 받은 글의 bookmark 값으로 책갈피 목록을 맞춘다.
// 잠금 네임스페이스는 lib/posts.ts 와 같아야 rev 순서 = 커밋 순서가 유지된다.
const LOCK_NS = 7001;

async function touchPost(tx: TransactionSql, logId: number, postId: number) {
  const [row] = await tx<{ rev: number }[]>`
    update posts set rev = nextval('post_rev_seq')
    where id = ${postId} and log_id = ${logId} and deleted_at is null
    returning rev`;
  if (!row) throw new HttpError(404, "글을 찾을 수 없습니다.");
  await tx`select pg_notify(${CHANNEL}, ${JSON.stringify({ logId, rev: row.rev })})`;
}

async function inLog<T>(logId: number, postId: number, fn: (tx: TransactionSql) => Promise<T>) {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK_NS}, ${logId})`;
    const [post] = await tx`select 1 from posts where id = ${postId} and log_id = ${logId} and deleted_at is null`;
    if (!post) throw new HttpError(404, "글을 찾을 수 없습니다.");
    await fn(tx);
    await touchPost(tx, logId, postId);
  });
  return (await getPost(postId))!;
}

export function validateNote(raw: unknown, { optional = false } = {}) {
  if ((raw === undefined || raw === null || raw === "") && optional) return null;
  if (typeof raw !== "string") throw new HttpError(400, "메모를 입력하세요.");
  const body = raw.replace(/\r\n?/g, "\n").trim();
  if (!body) {
    if (optional) return null;
    throw new HttpError(400, "메모를 입력하세요.");
  }
  if (body.length > BOOKMARK_NOTE_MAX_LENGTH) throw new HttpError(400, `메모는 ${BOOKMARK_NOTE_MAX_LENGTH}자까지 쓸 수 있습니다.`);
  return body;
}

/** 책갈피를 꽂는다 (이미 있으면 그대로). 메모를 함께 남길 수 있다. */
export function addBookmark(userId: number, logId: number, postId: number, note: string | null) {
  return inLog(logId, postId, async (tx) => {
    await tx`insert into bookmarks (post_id, created_by) values (${postId}, ${userId}) on conflict (post_id) do nothing`;
    if (note) await tx`insert into bookmark_notes (post_id, author_id, body) values (${postId}, ${userId}, ${note})`;
  });
}

/** 책갈피를 뺀다. 달린 메모도 함께 지워진다. */
export function removeBookmark(logId: number, postId: number) {
  return inLog(logId, postId, async (tx) => {
    const r = await tx`delete from bookmarks where post_id = ${postId}`;
    if (r.count === 0) throw new HttpError(404, "책갈피가 없습니다.");
  });
}

export function addNote(userId: number, logId: number, postId: number, body: string) {
  return inLog(logId, postId, async (tx) => {
    const [bm] = await tx`select 1 from bookmarks where post_id = ${postId}`;
    if (!bm) throw new HttpError(404, "책갈피가 없습니다.");
    await tx`insert into bookmark_notes (post_id, author_id, body) values (${postId}, ${userId}, ${body})`;
  });
}

/** 메모는 쓴 사람만 지울 수 있다. */
export function deleteNote(userId: number, logId: number, postId: number, noteId: number) {
  return inLog(logId, postId, async (tx) => {
    const r = await tx`delete from bookmark_notes where id = ${noteId} and post_id = ${postId} and author_id = ${userId}`;
    if (r.count === 0) throw new HttpError(404, "지울 수 있는 메모가 아닙니다.");
  });
}

/** 메모에 이모지 반응을 달거나 뺀다. 누구나. 글의 rev 가 올라 상대 화면에도 바로 반영된다. */
export function toggleNoteReaction(userId: number, logId: number, postId: number, noteId: number, key: unknown) {
  if (!isReactionKey(key)) throw new HttpError(400, "잘못된 요청입니다.");
  return inLog(logId, postId, async (tx) => {
    const [note] = await tx`select 1 from bookmark_notes where id = ${noteId} and post_id = ${postId}`;
    if (!note) throw new HttpError(404, "메모를 찾을 수 없습니다.");
    await toggleReaction(tx, userId, "bookmark_note_id", noteId, key);
  });
}
