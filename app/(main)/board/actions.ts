"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { TransactionSql } from "postgres";
import { actingId, requireUser, requireViewer } from "@/lib/auth";
import { listBoardMemos } from "@/lib/board";
import { readBoardLinks } from "@/lib/board-links";
import { readLogIds, setLinkedLogs } from "@/lib/log-links";
import { isChatFormat, parseChat, speakersOf, type ChatSpeaker } from "@/lib/chat-parse";
import { sql } from "@/lib/db";
import { canViewItem, checkSpace } from "@/lib/spaces";
import { notifyBoardActivity } from "@/lib/push";
import { toggleReaction } from "@/lib/reactions";
import { canReadPost, readSecretForm } from "@/lib/secret";
import { readThumbForm, saveThumb } from "@/lib/thumbs";
import {
  BOARD_CATEGORY_MAX,
  BOARD_COMMENT_MAX,
  BOARD_RAW_MAX,
  BOARD_SPEAKER_LABEL_MAX,
  BOARD_TAG_MAX,
  BOARD_TAGS_MAX,
  BOARD_TITLE_MAX,
  DOCUMENT_MEMO_MAX_LENGTH,
  isReactionKey,
  normalizeTag,
  type BoardMemo,
  type BoardReactionTarget,
} from "@/lib/types";

export type BoardFormState = { error?: string };
export type BoardActionResult = { error?: string };

function readForm(form: FormData) {
  const raw = String(form.get("raw") ?? "").replace(/\r\n?/g, "\n");
  if (!raw.trim()) return { error: "대화 내용을 붙여 넣으세요." } as const;
  if (raw.length > BOARD_RAW_MAX) return { error: `대화는 ${BOARD_RAW_MAX.toLocaleString()}자까지 올릴 수 있습니다.` } as const;

  const format = form.get("format");
  if (!isChatFormat(format)) return { error: "형식을 고르세요." } as const;
  const items = parseChat(raw, format);
  if (!items.some((i) => i.type === "msg")) return { error: "읽어 낸 메시지가 없습니다. 형식을 바꿔 보세요." } as const;

  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ");
  if (!title) return { error: "제목을 적으세요." } as const;
  if (title.length > BOARD_TITLE_MAX) return { error: `제목은 ${BOARD_TITLE_MAX}자까지 쓸 수 있습니다.` } as const;

  // 화자 설정은 실제로 나오는 이름만 남기고, 기본값과 같은 것도 그대로 저장한다(나중에 원문을 고쳐도 유지되도록).
  const names = new Set(speakersOf(items));
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(form.get("speakers") ?? "[]"));
  } catch {
    parsed = [];
  }
  const speakers: ChatSpeaker[] = [];
  for (const s of Array.isArray(parsed) ? parsed : []) {
    if (!s || typeof s !== "object") continue;
    const { name, label, side } = s as Record<string, unknown>;
    if (typeof name !== "string" || !names.has(name) || speakers.some((x) => x.name === name)) continue;
    const l = typeof label === "string" ? label.trim().slice(0, BOARD_SPEAKER_LABEL_MAX) : "";
    speakers.push({ name, label: l || name, side: side === "right" ? "right" : "left" });
  }

  const category = normalizeTag(String(form.get("category") ?? "")) || null;
  if (category !== null && category.length > BOARD_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG } as const;
  const tags = [...new Set(form.getAll("tags").map((v) => normalizeTag(String(v ?? ""))).filter(Boolean))];
  if (tags.some((t) => t.length > BOARD_TAG_MAX)) return { error: `태그는 ${BOARD_TAG_MAX}자까지 쓸 수 있습니다.` } as const;
  if (tags.length > BOARD_TAGS_MAX) return { error: `태그는 ${BOARD_TAGS_MAX}개까지 붙일 수 있습니다.` } as const;

  const l = readBoardLinks(form.get("links"));
  if ("error" in l) return { error: l.error } as const;

  return { raw, format, title, speakers, category, tags, links: l.links, logIds: readLogIds(form.getAll("logs")) } as const;
}

const CATEGORY_TOO_LONG = `카테고리 이름은 ${BOARD_CATEGORY_MAX}자까지 쓸 수 있습니다.`;

/** 이름으로 그 게시판의 카테고리 id 를 찾는다. 처음 쓰는 이름이면 만들어 둔다. */
async function categoryId(tx: TransactionSql, spaceId: number, name: string | null): Promise<number | null> {
  if (name === null) return null;
  await tx`insert into board_categories (space_id, name) values (${spaceId}, ${name}) on conflict (space_id, name) do nothing`;
  const [row] = await tx<{ id: number }[]>`select id from board_categories where space_id = ${spaceId} and name = ${name}`;
  return row.id;
}

/** 게시물의 태그를 names 로 맞춘다. 처음 쓰는 태그는 그 게시판에 만들어 둔다. */
async function setTags(tx: TransactionSql, spaceId: number, postId: number, names: string[]) {
  await tx`delete from board_post_tags where post_id = ${postId}`;
  if (names.length === 0) return;
  await tx`
    insert into board_tags (space_id, name) select ${spaceId}, unnest(${names}::text[])
    on conflict (space_id, name) do nothing`;
  await tx`
    insert into board_post_tags (post_id, tag_id)
    select ${postId}, id from board_tags where space_id = ${spaceId} and name = any(${names}::text[])`;
}

/** spaceId: 글을 올릴 아카이브 게시판 (새 글 화면이 bind 로 넘긴다) */
export async function createBoardPost(rawSpaceId: number, _prev: BoardFormState, form: FormData): Promise<BoardFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("board", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const r = readForm(form);
  if ("error" in r) return { error: r.error };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const t = await readThumbForm(form, "board", { spaceId });
  if ("error" in t) return { error: t.error };
  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: number }[]>`
      insert into board_posts (space_id, author_id, title, format, raw, speakers, links, category_id, secret, secret_password)
      values (${spaceId}, ${user.id}, ${r.title}, ${r.format}, ${r.raw}, ${sql.json(r.speakers)}, ${sql.json(r.links)}, ${await categoryId(tx, spaceId, r.category)},
        ${s.secret ?? false}, ${s.password ?? null})
      returning id`;
    await setTags(tx, spaceId, row.id, r.tags);
    await saveThumb(tx, "board", row.id, t.image);
    await setLinkedLogs(tx, "board", row.id, r.logIds);
    return row.id;
  });
  redirect(`/board/${id}`);
}

/** 수정은 올린 사람만 */
export async function updateBoardPost(id: number, _prev: BoardFormState, form: FormData): Promise<BoardFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = readForm(form);
  if ("error" in r) return { error: r.error };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const t = await readThumbForm(form, "board", { postId: id });
  if ("error" in t) return { error: t.error };
  const ok = await sql.begin(async (tx) => {
    const [post] = await tx<{ space_id: number }[]>`
      select space_id from board_posts where id = ${id} and author_id = ${user.id} for update`;
    if (!post) return false;
    await tx`
      update board_posts set title = ${r.title}, format = ${r.format}, raw = ${r.raw},
        speakers = ${sql.json(r.speakers)}, links = ${sql.json(r.links)}, category_id = ${await categoryId(tx, post.space_id, r.category)},
        secret = ${s.secret ?? tx`secret`}, secret_password = ${s.password === undefined ? tx`secret_password` : s.password}, updated_at = now()
      where id = ${id}`;
    // 비밀번호가 바뀌었으면 전에 맞힌 사람도 다시 입력해야 한다
    if (s.password !== undefined) await tx`delete from secret_unlocks where kind = 'board' and post_id = ${id}`;
    await setTags(tx, post.space_id, id, r.tags);
    await saveThumb(tx, "board", id, t.image);
    await setLinkedLogs(tx, "board", id, r.logIds);
    return true;
  });
  if (!ok) return { error: "올린 사람만 고칠 수 있습니다." };
  redirect(`/board/${id}`);
}

/** 삭제도 올린 사람만. 댓글은 함께 지워진다. */
export async function deleteBoardPost(id: number): Promise<BoardActionResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const [row] = await sql<{ space_id: number }[]>`
    delete from board_posts where id = ${id} and author_id = ${user.id} returning space_id`;
  if (!row) return { error: "올린 사람만 삭제할 수 있습니다." };
  redirect(`/board?s=${row.space_id}`);
}

export async function addBoardComment(postId: number, body: string): Promise<BoardActionResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId)) return { error: "잘못된 요청입니다." };
  const text = typeof body === "string" ? body.trim() : "";
  if (!text) return { error: "댓글 내용을 적으세요." };
  if (text.length > BOARD_COMMENT_MAX) return { error: `댓글은 ${BOARD_COMMENT_MAX}자까지 쓸 수 있습니다.` };
  const res = await sql`
    insert into board_comments (post_id, author_id, body)
    select ${postId}, ${user.id}, ${text} where exists (select 1 from board_posts where id = ${postId})`;
  if (res.count === 0) return { error: "게시물을 찾을 수 없습니다." };
  // 푸시는 응답을 늦추지 않도록 응답 후에 보낸다.
  after(() => notifyBoardActivity({ userId: user.id, postId, kind: "comment", body: text }));
  refresh();
  return {};
}

/** 댓글은 적은 사람만 지운다 */
export async function deleteBoardComment(commentId: number): Promise<BoardActionResult> {
  const user = await requireUser();
  if (!Number.isInteger(commentId)) return { error: "잘못된 요청입니다." };
  const res = await sql`delete from board_comments where id = ${commentId} and author_id = ${user.id}`;
  if (res.count === 0) return { error: "적은 사람만 지울 수 있습니다." };
  refresh();
  return {};
}

// ---------- 카테고리 편집 (목록의 + 버튼) ----------
// 로그 카테고리처럼 누구나 만들고 고칠 수 있다.

export async function addBoardCategory(rawSpaceId: number, name: string): Promise<BoardActionResult> {
  await requireUser();
  const spaceId = await checkSpace("board", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG };
  const r = await sql`insert into board_categories (space_id, name) values (${spaceId}, ${n}) on conflict (space_id, name) do nothing`;
  if (r.count === 0) return { error: "같은 이름의 카테고리가 있습니다." };
  refresh();
  return {};
}

export async function renameBoardCategory(id: number, name: string): Promise<BoardActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG };
  const [taken] = await sql`
    select 1 from board_categories where name = ${n} and id <> ${id}
      and space_id = (select space_id from board_categories where id = ${id})`;
  if (taken) return { error: "같은 이름의 카테고리가 있습니다." };
  const r = await sql`update board_categories set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "카테고리를 찾을 수 없습니다." };
  refresh();
  return {};
}

/** 지우면 그 카테고리였던 게시물은 카테고리 없음으로 남는다. */
export async function deleteBoardCategory(id: number): Promise<BoardActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from board_categories where id = ${id}`;
  refresh();
  return {};
}

// ---------- 대화 위에 붙이는 메모 ----------
// 누구나 붙이고 댓글을 달 수 있다. 메모·댓글을 고치거나 지우는 건 적은 사람만.
// 모두 바뀐 뒤의 메모 전체 목록을 돌려줘서 화면이 그대로 갈아 끼운다.

export type BoardMemoResult = { error?: string; memos?: BoardMemo[]; id?: number };

const ITEM_INDEX_MAX = 100000;
const ratio = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
const itemIndexOf = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= ITEM_INDEX_MAX ? (v as number) : null);

function memoBody(value: unknown): { body: string } | { error: string } {
  const body = typeof value === "string" ? value.trim() : "";
  if (!body) return { error: "내용을 적어 주세요." };
  if (body.length > DOCUMENT_MEMO_MAX_LENGTH) return { error: `${DOCUMENT_MEMO_MAX_LENGTH}자 이하로 적어 주세요.` };
  return { body };
}

export async function addBoardMemo(
  postId: number,
  input: { itemIndex: number; x: number; y: number; body: string },
): Promise<BoardMemoResult> {
  const user = await requireUser();
  const x = ratio(input?.x);
  const y = ratio(input?.y);
  const itemIndex = itemIndexOf(input?.itemIndex);
  if (!Number.isInteger(postId) || x === null || y === null || itemIndex === null) return { error: "잘못된 요청입니다." };
  const b = memoBody(input.body);
  if ("error" in b) return b;
  const [row] = await sql<{ id: number }[]>`
    insert into board_memos (post_id, item_index, x, y, body, author_id)
    select ${postId}, ${itemIndex}, ${x}, ${y}, ${b.body}, ${user.id}
    where exists (select 1 from board_posts where id = ${postId})
    returning id`;
  if (!row) return { error: "게시물을 찾을 수 없습니다." };
  after(() => notifyBoardActivity({ userId: user.id, postId, kind: "memo", memoId: row.id, body: b.body }));
  return { id: row.id, memos: await listBoardMemos(postId) };
}

/** 내용을 고치거나(body) 자리를 옮긴다(itemIndex, x, y). 적은 사람만 */
export async function updateBoardMemo(
  postId: number,
  memoId: number,
  input: { body?: string; itemIndex?: number; x?: number; y?: number },
): Promise<BoardMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId)) return { error: "잘못된 요청입니다." };
  let body: string | null = null;
  if (input?.body !== undefined) {
    const b = memoBody(input.body);
    if ("error" in b) return b;
    body = b.body;
  }
  const x = input?.x === undefined ? null : ratio(input.x);
  const y = input?.y === undefined ? null : ratio(input.y);
  const itemIndex = input?.itemIndex === undefined ? null : itemIndexOf(input.itemIndex);
  const r = await sql`
    update board_memos set body = coalesce(${body}, body), x = coalesce(${x}, x), y = coalesce(${y}, y),
      item_index = coalesce(${itemIndex}, item_index),
      -- 자리만 옮긴 건 "고침" 으로 치지 않는다 (오른쪽의 body 는 고치기 전 값)
      updated_at = case when ${body}::text is not null and ${body}::text <> body then now() else updated_at end
    where id = ${memoId} and post_id = ${postId} and author_id = ${user.id}`;
  if (r.count === 0) return { error: "적은 사람만 고칠 수 있습니다." };
  return { memos: await listBoardMemos(postId) };
}

export async function deleteBoardMemo(postId: number, memoId: number): Promise<BoardMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId)) return { error: "잘못된 요청입니다." };
  const r = await sql`delete from board_memos where id = ${memoId} and post_id = ${postId} and author_id = ${user.id}`;
  if (r.count === 0) return { error: "적은 사람만 지울 수 있습니다." };
  return { memos: await listBoardMemos(postId) };
}

export async function addBoardMemoComment(postId: number, memoId: number, body: string): Promise<BoardMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId)) return { error: "잘못된 요청입니다." };
  const b = memoBody(body);
  if ("error" in b) return b;
  const r = await sql`
    insert into board_memo_comments (memo_id, author_id, body)
    select ${memoId}, ${user.id}, ${b.body}
    where exists (select 1 from board_memos where id = ${memoId} and post_id = ${postId})`;
  if (r.count === 0) return { error: "메모를 찾을 수 없습니다." };
  after(() => notifyBoardActivity({ userId: user.id, postId, kind: "memoComment", memoId, body: b.body }));
  return { memos: await listBoardMemos(postId) };
}

export async function deleteBoardMemoComment(postId: number, memoId: number, commentId: number): Promise<BoardMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId) || !Number.isInteger(commentId)) return { error: "잘못된 요청입니다." };
  const r = await sql`
    delete from board_memo_comments c using board_memos m
    where c.id = ${commentId} and c.memo_id = ${memoId} and c.author_id = ${user.id}
      and m.id = c.memo_id and m.post_id = ${postId}`;
  if (r.count === 0) return { error: "적은 사람만 지울 수 있습니다." };
  return { memos: await listBoardMemos(postId) };
}

// ---------- 이모지 반응 ----------
// 댓글·메모·메모 댓글에 누구나 단다. 같은 반응을 다시 누르면 뺀다.
// 댓글은 화면을 새로 그리고, 메모 쪽은 바뀐 메모 전체 목록을 돌려준다.

const REACTION_COLUMN = { comment: "board_comment_id", memo: "board_memo_id", memoComment: "board_memo_comment_id" } as const;

export async function toggleBoardReaction(postId: number, target: BoardReactionTarget, key: string): Promise<BoardMemoResult> {
  // 방문자도 반응을 단다 (actorId 가 음수)
  const viewer = await requireViewer("board");
  const column = target && Object.hasOwn(REACTION_COLUMN, target.kind) ? REACTION_COLUMN[target.kind] : null;
  if (!Number.isInteger(postId) || !column || !Number.isInteger(target.id) || !isReactionKey(key)) return { error: "잘못된 요청입니다." };
  if (!(await canReadPost("board", postId))) return { error: "글을 찾을 수 없습니다." };

  if (!(await canViewItem(viewer, "board", postId))) return { error: "글을 찾을 수 없습니다." };
  // 대상이 이 게시물에 달린 것인지 확인한다.
  const [found] =
    target.kind === "comment"
      ? await sql`select 1 from board_comments where id = ${target.id} and post_id = ${postId}`
      : target.kind === "memo"
        ? await sql`select 1 from board_memos where id = ${target.id} and post_id = ${postId}`
        : await sql`
            select 1 from board_memo_comments c join board_memos m on m.id = c.memo_id
            where c.id = ${target.id} and m.post_id = ${postId}`;
  if (!found) return { error: "글을 찾을 수 없습니다." };
  const actor = await actingId(viewer);
  if (actor === null) return { error: "요청이 너무 많습니다. 잠시 뒤에 다시 시도하세요." };
  await toggleReaction(sql, actor, column, target.id, key);

  if (target.kind === "comment") {
    refresh();
    return {};
  }
  return { memos: await listBoardMemos(postId) };
}

// ---------- 태그 이름 바꾸기 (목록 태그 줄의 연필 버튼) ----------
// 태그는 이름 하나로 글과 이어져 있어서, 이름만 바꾸면 그 태그가 붙은 글에 모두 반영된다.

export async function renameBoardTag(id: number, name: string): Promise<BoardActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_TAG_MAX) return { error: `태그는 ${BOARD_TAG_MAX}자까지 쓸 수 있습니다.` };
  const [taken] = await sql`
    select 1 from board_tags where name = ${n} and id <> ${id}
      and space_id = (select space_id from board_tags where id = ${id})`;
  if (taken) return { error: "같은 이름의 태그가 있습니다." };
  const r = await sql`update board_tags set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "태그를 찾을 수 없습니다." };
  refresh();
  return {};
}
