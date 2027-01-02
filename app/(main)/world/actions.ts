"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { TransactionSql } from "postgres";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { checkSpace } from "@/lib/spaces";
import { GALLERY_MAX_BYTES, normalizeGallery } from "@/lib/gallery-image";
import { sniffImage } from "@/lib/image";
import { readSecretForm } from "@/lib/secret";
import { listWorldMemos, listWorldTemplates } from "@/lib/world";
import { readFields, readShapes, searchTextOf } from "@/lib/world-fields";
import { readThumbForm, saveThumb } from "@/lib/thumbs";
import {
  BOARD_CATEGORY_MAX,
  BOARD_TAG_MAX,
  BOARD_TAGS_MAX,
  DOCUMENT_MEMO_MAX_LENGTH,
  WORLD_COMMENT_MAX,
  WORLD_IMPORTANCE_MAX,
  WORLD_IMPORTANCE_MIN,
  WORLD_LINK_LABEL_MAX,
  WORLD_LINKS_MAX,
  WORLD_TEMPLATE_NAME_MAX,
  WORLD_TITLE_MAX,
  normalizeTag,
  type WorldField,
  type WorldMemo,
  type WorldTemplate,
} from "@/lib/types";

export type WorldFormState = { error?: string };
export type WorldActionResult = { error?: string };

const CATEGORY_TOO_LONG = `카테고리 이름은 ${BOARD_CATEGORY_MAX}자까지 쓸 수 있습니다.`;

function readForm(form: FormData) {
  const title = String(form.get("title") ?? "").trim().replace(/\s+/g, " ");
  if (!title) return { error: "제목을 적으세요." } as const;
  if (title.length > WORLD_TITLE_MAX) return { error: `제목은 ${WORLD_TITLE_MAX}자까지 쓸 수 있습니다.` } as const;

  let parsed: unknown;
  try {
    parsed = JSON.parse(String(form.get("fields") ?? "[]"));
  } catch {
    return { error: "잘못된 요청입니다." } as const;
  }
  const f = readFields(parsed);
  if ("error" in f) return { error: f.error } as const;

  const category = normalizeTag(String(form.get("category") ?? "")) || null;
  if (category !== null && category.length > BOARD_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG } as const;
  const tags = [...new Set(form.getAll("tags").map((v) => normalizeTag(String(v ?? ""))).filter(Boolean))];
  if (tags.some((t) => t.length > BOARD_TAG_MAX)) return { error: `태그는 ${BOARD_TAG_MAX}자까지 쓸 수 있습니다.` } as const;
  if (tags.length > BOARD_TAGS_MAX) return { error: `태그는 ${BOARD_TAGS_MAX}개까지 붙일 수 있습니다.` } as const;

  const importance = Number(form.get("importance"));
  if (!Number.isInteger(importance) || importance < WORLD_IMPORTANCE_MIN || importance > WORLD_IMPORTANCE_MAX)
    return { error: "중요도를 고르세요." } as const;

  const realm = normalizeTag(String(form.get("realm") ?? "")) || null;
  if (realm !== null && realm.length > BOARD_CATEGORY_MAX) return { error: REALM_TOO_LONG } as const;

  // links: [{ id, label }] JSON. 같은 글은 한 번만, 키워드는 한 줄로 다듬는다.
  let rawLinks: unknown;
  try {
    rawLinks = JSON.parse(String(form.get("links") ?? "[]"));
  } catch {
    return { error: "잘못된 요청입니다." } as const;
  }
  const links: { id: number; label: string }[] = [];
  for (const l of Array.isArray(rawLinks) ? rawLinks : []) {
    const id = (l as { id?: unknown })?.id;
    if (!Number.isInteger(id) || (id as number) <= 0 || links.some((x) => x.id === id)) continue;
    const label = String((l as { label?: unknown }).label ?? "").replace(/\s+/g, " ").trim();
    if (label.length > WORLD_LINK_LABEL_MAX) return { error: `연결 키워드는 ${WORLD_LINK_LABEL_MAX}자까지 쓸 수 있습니다.` } as const;
    links.push({ id: id as number, label });
  }
  if (links.length > WORLD_LINKS_MAX) return { error: `연결은 ${WORLD_LINKS_MAX}개까지 할 수 있습니다.` } as const;

  return { title, fields: f.fields, category, tags, importance, realm, links } as const;
}

const REALM_TOO_LONG = `세계의 분류 이름은 ${BOARD_CATEGORY_MAX}자까지 쓸 수 있습니다.`;

async function realmId(tx: TransactionSql, spaceId: number, name: string | null): Promise<number | null> {
  if (name === null) return null;
  await tx`insert into world_realms (space_id, name) values (${spaceId}, ${name}) on conflict (space_id, name) do nothing`;
  const [row] = await tx<{ id: number }[]>`select id from world_realms where space_id = ${spaceId} and name = ${name}`;
  return row.id;
}

/** 글의 연결(과 키워드)을 links 로 맞춘다. 같은 세계의 분류(둘 다 없음 포함)인 글만 남긴다. */
async function setLinks(tx: TransactionSql, postId: number, links: { id: number; label: string }[]) {
  await tx`delete from world_links where a_id = ${postId} or b_id = ${postId}`;
  const others = links.filter((l) => l.id !== postId);
  if (others.length === 0) return;
  await tx`
    insert into world_links (a_id, b_id, label)
    select least(${postId}::int, o.id), greatest(${postId}::int, o.id), x.label
    from unnest(${others.map((l) => l.id)}::int[], ${others.map((l) => l.label)}::text[]) as x(id, label)
    join world_posts o on o.id = x.id
    join world_posts me on me.id = ${postId}
    where o.realm_id is not distinct from me.realm_id and o.space_id = me.space_id
    on conflict do nothing`;
}

async function categoryId(tx: TransactionSql, spaceId: number, name: string | null): Promise<number | null> {
  if (name === null) return null;
  await tx`insert into world_categories (space_id, name) values (${spaceId}, ${name}) on conflict (space_id, name) do nothing`;
  const [row] = await tx<{ id: number }[]>`select id from world_categories where space_id = ${spaceId} and name = ${name}`;
  return row.id;
}

async function setTags(tx: TransactionSql, spaceId: number, postId: number, names: string[]) {
  await tx`delete from world_post_tags where post_id = ${postId}`;
  if (names.length === 0) return;
  await tx`
    insert into world_tags (space_id, name) select ${spaceId}, unnest(${names}::text[])
    on conflict (space_id, name) do nothing`;
  await tx`
    insert into world_post_tags (post_id, tag_id)
    select ${postId}, id from world_tags where space_id = ${spaceId} and name = any(${names}::text[])`;
}

/**
 * 필드의 이미지를 이 글에 붙이고, 붙일 수 없는 id(남의 미저장 이미지 등)는 필드에서 뺀다.
 * 필드에서 빠진 이 글의 이미지와 하루 넘게 저장되지 않은 이미지는 지운다.
 * 지운 필드에 붙어 있던 메모도 지운다.
 */
async function settle(tx: TransactionSql, postId: number, userId: number, fields: WorldField[]) {
  const wanted = fields.flatMap((f) => (f.type === "image" ? f.images : []));
  const owned = await tx<{ id: number }[]>`
    update world_images set post_id = ${postId}
    where id = any(${wanted}::int[]) and (post_id = ${postId} or (post_id is null and uploader_id = ${userId}))
    returning id`;
  const ok = new Set(owned.map((r) => r.id));
  const final = fields.map((f) => (f.type === "image" ? { ...f, images: f.images.filter((id) => ok.has(id)) } : f));
  await tx`delete from world_images where post_id = ${postId} and id <> all(${[...ok]}::int[])`;
  await tx`delete from world_images where post_id is null and created_at < now() - interval '1 day'`;
  await tx`delete from world_memos where post_id = ${postId} and field_id <> all(${fields.map((f) => f.id)}::text[])`;
  return final;
}

/** spaceId: 글을 올릴 월드 게시판 (새 글 화면이 bind 로 넘긴다) */
export async function createWorldPost(rawSpaceId: number, _prev: WorldFormState, form: FormData): Promise<WorldFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("world", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const r = readForm(form);
  if ("error" in r) return { error: r.error };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const t = await readThumbForm(form, "world", { spaceId });
  if ("error" in t) return { error: t.error };
  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: number }[]>`
      insert into world_posts (space_id, author_id, title, category_id, realm_id, importance, secret, secret_password)
      values (${spaceId}, ${user.id}, ${r.title}, ${await categoryId(tx, spaceId, r.category)}, ${await realmId(tx, spaceId, r.realm)}, ${r.importance},
        ${s.secret ?? false}, ${s.password ?? null})
      returning id`;
    const fields = await settle(tx, row.id, user.id, r.fields);
    await tx`
      update world_posts set fields = ${sql.json(fields)}, search_text = ${searchTextOf(r.title, fields)}
      where id = ${row.id}`;
    await setTags(tx, spaceId, row.id, r.tags);
    await saveThumb(tx, "world", row.id, t.image);
    await setLinks(tx, row.id, r.links);
    return row.id;
  });
  redirect(`/world/${id}`);
}

/** 수정은 올린 사람만 */
export async function updateWorldPost(id: number, _prev: WorldFormState, form: FormData): Promise<WorldFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = readForm(form);
  if ("error" in r) return { error: r.error };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const t = await readThumbForm(form, "world", { postId: id });
  if ("error" in t) return { error: t.error };
  const ok = await sql.begin(async (tx) => {
    const [mine] = await tx<{ space_id: number }[]>`
      select space_id from world_posts where id = ${id} and author_id = ${user.id} for update`;
    if (!mine) return false;
    const fields = await settle(tx, id, user.id, r.fields);
    await tx`
      update world_posts set title = ${r.title}, category_id = ${await categoryId(tx, mine.space_id, r.category)},
        realm_id = ${await realmId(tx, mine.space_id, r.realm)}, importance = ${r.importance},
        fields = ${sql.json(fields)}, search_text = ${searchTextOf(r.title, fields)},
        secret = ${s.secret ?? tx`secret`}, secret_password = ${s.password === undefined ? tx`secret_password` : s.password}, updated_at = now()
      where id = ${id}`;
    // 비밀번호가 바뀌었으면 전에 맞힌 사람도 다시 입력해야 한다
    if (s.password !== undefined) await tx`delete from secret_unlocks where kind = 'world' and post_id = ${id}`;
    await setTags(tx, mine.space_id, id, r.tags);
    await saveThumb(tx, "world", id, t.image);
    // 분류가 바뀌었으면 다른 분류의 글과의 연결은 여기서 빠진다.
    await setLinks(tx, id, r.links);
    return true;
  });
  if (!ok) return { error: "올린 사람만 고칠 수 있습니다." };
  redirect(`/world/${id}`);
}

/** 삭제도 올린 사람만. 이미지·댓글·메모는 함께 지워진다. */
export async function deleteWorldPost(id: number): Promise<WorldActionResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const [row] = await sql<{ space_id: number }[]>`
    delete from world_posts where id = ${id} and author_id = ${user.id} returning space_id`;
  if (!row) return { error: "올린 사람만 삭제할 수 있습니다." };
  redirect(`/world?s=${row.space_id}`);
}

// ---------- 이미지 ----------
// 큰 이미지 여러 장을 한 번에 보내면 요청 크기 제한에 걸리므로, 고르는 즉시 한 장씩 올린다.

export async function uploadWorldImage(form: FormData): Promise<{ error?: string; id?: number }> {
  const user = await requireUser();
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > GALLERY_MAX_BYTES) return { error: `이미지는 ${GALLERY_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  let photo;
  try {
    photo = await normalizeGallery(raw);
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  const [row] = await sql<{ id: number }[]>`
    insert into world_images (uploader_id, image, width, height)
    values (${user.id}, ${photo.data}, ${photo.width}, ${photo.height}) returning id`;
  return { id: row.id };
}

// ---------- 템플릿 ----------
// 누구나 만들고, 같은 이름으로 저장하면 덮어쓴다. 바뀐 뒤의 전체 목록을 돌려준다.

export async function saveWorldTemplate(
  rawSpaceId: number,
  name: string,
  fields: unknown,
): Promise<{ error?: string; templates?: WorldTemplate[] }> {
  await requireUser();
  const spaceId = await checkSpace("world", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "템플릿 이름을 쓰세요." };
  if (n.length > WORLD_TEMPLATE_NAME_MAX) return { error: `템플릿 이름은 ${WORLD_TEMPLATE_NAME_MAX}자까지 쓸 수 있습니다.` };
  const shapes = readShapes(fields);
  if (shapes.length === 0) return { error: "필드를 하나 이상 넣어 주세요." };
  await sql`
    insert into world_templates (space_id, name, fields) values (${spaceId}, ${n}, ${sql.json(shapes)})
    on conflict (space_id, name) do update set fields = excluded.fields, updated_at = now()`;
  return { templates: await listWorldTemplates(spaceId) };
}

export async function deleteWorldTemplate(id: number): Promise<{ error?: string; templates?: WorldTemplate[] }> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const [row] = await sql<{ space_id: number }[]>`delete from world_templates where id = ${id} returning space_id`;
  return { templates: row ? await listWorldTemplates(row.space_id) : [] };
}

// ---------- 카테고리 편집 (목록의 + 버튼) ----------

export async function addWorldCategory(rawSpaceId: number, name: string): Promise<WorldActionResult> {
  await requireUser();
  const spaceId = await checkSpace("world", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG };
  const r = await sql`insert into world_categories (space_id, name) values (${spaceId}, ${n}) on conflict (space_id, name) do nothing`;
  if (r.count === 0) return { error: "같은 이름의 카테고리가 있습니다." };
  refresh();
  return {};
}

export async function renameWorldCategory(id: number, name: string): Promise<WorldActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG };
  const [taken] = await sql`
    select 1 from world_categories where name = ${n} and id <> ${id}
      and space_id = (select space_id from world_categories where id = ${id})`;
  if (taken) return { error: "같은 이름의 카테고리가 있습니다." };
  const r = await sql`update world_categories set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "카테고리를 찾을 수 없습니다." };
  refresh();
  return {};
}

export async function deleteWorldCategory(id: number): Promise<WorldActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from world_categories where id = ${id}`;
  refresh();
  return {};
}

// ---------- 세계의 분류 편집 (목록의 + 버튼) ----------
// 카테고리처럼 누구나 만들고 고친다. 지우면 그 분류였던 글은 분류 없음이 되고, 서로의 연결은 남는다.

export async function addWorldRealm(rawSpaceId: number, name: string): Promise<WorldActionResult> {
  await requireUser();
  const spaceId = await checkSpace("world", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_CATEGORY_MAX) return { error: REALM_TOO_LONG };
  const r = await sql`insert into world_realms (space_id, name) values (${spaceId}, ${n}) on conflict (space_id, name) do nothing`;
  if (r.count === 0) return { error: "같은 이름의 분류가 있습니다." };
  refresh();
  return {};
}

export async function renameWorldRealm(id: number, name: string): Promise<WorldActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_CATEGORY_MAX) return { error: REALM_TOO_LONG };
  const [taken] = await sql`
    select 1 from world_realms where name = ${n} and id <> ${id}
      and space_id = (select space_id from world_realms where id = ${id})`;
  if (taken) return { error: "같은 이름의 분류가 있습니다." };
  const r = await sql`update world_realms set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "분류를 찾을 수 없습니다." };
  refresh();
  return {};
}

export async function deleteWorldRealm(id: number): Promise<WorldActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from world_realms where id = ${id}`;
  refresh();
  return {};
}

// ---------- 연관성 보드 ----------

/** 카드를 끌어 놓은 자리(보드에 대한 비율)를 저장한다. 누구나 옮길 수 있고, 모두에게 같은 자리로 보인다. */
export async function moveWorldBoardCard(id: number, x: number, y: number): Promise<WorldActionResult> {
  await requireUser();
  const fx = typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : null;
  const fy = typeof y === "number" && Number.isFinite(y) ? Math.min(1, Math.max(0, y)) : null;
  if (!Number.isInteger(id) || fx === null || fy === null) return { error: "잘못된 요청입니다." };
  const r = await sql`update world_posts set board_x = ${fx}, board_y = ${fy} where id = ${id}`;
  if (r.count === 0) return { error: "글을 찾을 수 없습니다." };
  return {};
}

// ---------- 댓글 ----------

export async function addWorldComment(postId: number, body: string): Promise<WorldActionResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId)) return { error: "잘못된 요청입니다." };
  const text = typeof body === "string" ? body.trim() : "";
  if (!text) return { error: "댓글 내용을 적으세요." };
  if (text.length > WORLD_COMMENT_MAX) return { error: `댓글은 ${WORLD_COMMENT_MAX}자까지 쓸 수 있습니다.` };
  const res = await sql`
    insert into world_comments (post_id, author_id, body)
    select ${postId}, ${user.id}, ${text} where exists (select 1 from world_posts where id = ${postId})`;
  if (res.count === 0) return { error: "게시물을 찾을 수 없습니다." };
  refresh();
  return {};
}

export async function deleteWorldComment(commentId: number): Promise<WorldActionResult> {
  const user = await requireUser();
  if (!Number.isInteger(commentId)) return { error: "잘못된 요청입니다." };
  const res = await sql`delete from world_comments where id = ${commentId} and author_id = ${user.id}`;
  if (res.count === 0) return { error: "적은 사람만 지울 수 있습니다." };
  refresh();
  return {};
}

// ---------- 메모 ----------
// 누구나 붙이고 댓글을 달 수 있다. 고치거나 지우는 건 적은 사람만. 바뀐 뒤의 전체 목록을 돌려준다.

export type WorldMemoResult = { error?: string; memos?: WorldMemo[]; id?: number };

const ratio = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
const fieldIdOf = (v: unknown) => (typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : null);

function memoBody(value: unknown): { body: string } | { error: string } {
  const body = typeof value === "string" ? value.trim() : "";
  if (!body) return { error: "내용을 적어 주세요." };
  if (body.length > DOCUMENT_MEMO_MAX_LENGTH) return { error: `${DOCUMENT_MEMO_MAX_LENGTH}자 이하로 적어 주세요.` };
  return { body };
}

export async function addWorldMemo(
  postId: number,
  input: { fieldId: string; x: number; y: number; body: string },
): Promise<WorldMemoResult> {
  const user = await requireUser();
  const x = ratio(input?.x);
  const y = ratio(input?.y);
  const fieldId = fieldIdOf(input?.fieldId);
  if (!Number.isInteger(postId) || x === null || y === null || fieldId === null) return { error: "잘못된 요청입니다." };
  const b = memoBody(input.body);
  if ("error" in b) return b;
  // 그 필드가 글에 있을 때만 붙인다.
  const [row] = await sql<{ id: number }[]>`
    insert into world_memos (post_id, field_id, x, y, body, author_id)
    select ${postId}, ${fieldId}, ${x}, ${y}, ${b.body}, ${user.id}
    where exists (select 1 from world_posts p, jsonb_array_elements(p.fields) f where p.id = ${postId} and f->>'id' = ${fieldId})
    returning id`;
  if (!row) return { error: "글이나 필드를 찾을 수 없습니다." };
  return { id: row.id, memos: await listWorldMemos(postId) };
}

/** 내용을 고치거나(body) 같은 필드 안에서 자리를 옮긴다(x, y). 적은 사람만 */
export async function updateWorldMemo(
  postId: number,
  memoId: number,
  input: { body?: string; x?: number; y?: number },
): Promise<WorldMemoResult> {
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
  const r = await sql`
    update world_memos set body = coalesce(${body}, body), x = coalesce(${x}, x), y = coalesce(${y}, y),
      updated_at = case when ${body}::text is not null and ${body}::text <> body then now() else updated_at end
    where id = ${memoId} and post_id = ${postId} and author_id = ${user.id}`;
  if (r.count === 0) return { error: "적은 사람만 고칠 수 있습니다." };
  return { memos: await listWorldMemos(postId) };
}

export async function deleteWorldMemo(postId: number, memoId: number): Promise<WorldMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId)) return { error: "잘못된 요청입니다." };
  const r = await sql`delete from world_memos where id = ${memoId} and post_id = ${postId} and author_id = ${user.id}`;
  if (r.count === 0) return { error: "적은 사람만 지울 수 있습니다." };
  return { memos: await listWorldMemos(postId) };
}

export async function addWorldMemoComment(postId: number, memoId: number, body: string): Promise<WorldMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId)) return { error: "잘못된 요청입니다." };
  const b = memoBody(body);
  if ("error" in b) return b;
  const r = await sql`
    insert into world_memo_comments (memo_id, author_id, body)
    select ${memoId}, ${user.id}, ${b.body}
    where exists (select 1 from world_memos where id = ${memoId} and post_id = ${postId})`;
  if (r.count === 0) return { error: "메모를 찾을 수 없습니다." };
  return { memos: await listWorldMemos(postId) };
}

export async function deleteWorldMemoComment(postId: number, memoId: number, commentId: number): Promise<WorldMemoResult> {
  const user = await requireUser();
  if (!Number.isInteger(postId) || !Number.isInteger(memoId) || !Number.isInteger(commentId)) return { error: "잘못된 요청입니다." };
  const r = await sql`
    delete from world_memo_comments c using world_memos m
    where c.id = ${commentId} and c.memo_id = ${memoId} and c.author_id = ${user.id}
      and m.id = c.memo_id and m.post_id = ${postId}`;
  if (r.count === 0) return { error: "적은 사람만 지울 수 있습니다." };
  return { memos: await listWorldMemos(postId) };
}

// ---------- 태그 이름 바꾸기 (목록 태그 줄의 연필 버튼) ----------
// 태그는 이름 하나로 글과 이어져 있어서, 이름만 바꾸면 그 태그가 붙은 글에 모두 반영된다.

export async function renameWorldTag(id: number, name: string): Promise<WorldActionResult> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > BOARD_TAG_MAX) return { error: `태그는 ${BOARD_TAG_MAX}자까지 쓸 수 있습니다.` };
  const [taken] = await sql`
    select 1 from world_tags where name = ${n} and id <> ${id}
      and space_id = (select space_id from world_tags where id = ${id})`;
  if (taken) return { error: "같은 이름의 태그가 있습니다." };
  const r = await sql`update world_tags set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "태그를 찾을 수 없습니다." };
  refresh();
  return {};
}
