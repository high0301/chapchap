"use server";

import { refresh } from "next/cache";
import type { TransactionSql } from "postgres";
import { actingId, requireUser, requireViewer } from "@/lib/auth";
import { canViewItem, checkSpace } from "@/lib/spaces";
import { sql } from "@/lib/db";
import { GALLERY_MAX_BYTES, normalizeGallery } from "@/lib/gallery-image";
import { sniffImage } from "@/lib/image";
import { toggleReaction } from "@/lib/reactions";
import { canReadPost, readSecretForm } from "@/lib/secret";
import { GALLERY_CAPTION_MAX, GALLERY_PHOTOS_MAX, GALLERY_TAG_MAX, isReactionKey, normalizeTag } from "@/lib/types";

export type GalleryFormState = { error?: string; ok?: number };

function readCaption(raw: unknown) {
  const caption = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (caption.length > GALLERY_CAPTION_MAX) return { error: `설명은 ${GALLERY_CAPTION_MAX}자까지 쓸 수 있습니다.` };
  return { caption: caption || null };
}

function readLogIds(values: unknown[]) {
  return [...new Set(values.map(String).filter((v) => /^\d{1,9}$/.test(v)).map(Number))].slice(0, 50);
}

function readTags(values: unknown[]) {
  const names = values.map((v) => normalizeTag(String(v ?? ""))).filter(Boolean);
  if (names.some((n) => n.length > GALLERY_TAG_MAX)) return { error: `태그는 ${GALLERY_TAG_MAX}자까지 쓸 수 있습니다.` };
  return { names: [...new Set(names)].slice(0, 30) };
}

/** 처음 쓰는 태그는 그 게시판에 만들어 두고 이미지에 붙인다. */
async function linkTags(tx: TransactionSql, spaceId: number, imageId: number, names: string[]) {
  if (!names.length) return;
  await tx`
    insert into gallery_tags (space_id, name) select ${spaceId}, unnest(${names}::text[])
    on conflict (space_id, name) do nothing`;
  await tx`
    insert into gallery_image_tags (image_id, tag_id)
    select ${imageId}, id from gallery_tags where space_id = ${spaceId} and name = any(${names}::text[])
    on conflict do nothing`;
}

async function readPhoto(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > GALLERY_MAX_BYTES) return { error: `이미지는 ${GALLERY_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    return { photo: await normalizeGallery(raw) };
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
}

// 큰 이미지 여러 장을 한 번에 보내면 요청 크기 제한에 걸리므로, 게시물은 첫 장과 함께 만들고
// 나머지는 addGalleryPhoto 로 한 장씩 따로 올린다.
export async function addGalleryImage(form: FormData): Promise<GalleryFormState & { id?: number }> {
  const user = await requireUser();
  const spaceId = await checkSpace("gallery", form.get("space"));
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const c = readCaption(form.get("caption"));
  if ("error" in c) return { error: c.error };
  const logIds = readLogIds(form.getAll("logs"));
  const t = readTags(form.getAll("tags"));
  if ("error" in t) return { error: t.error };
  const blur = form.get("blur") === "on";
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };

  const p = await readPhoto(form.get("image"));
  if ("error" in p) return { error: p.error };

  const id = await sql.begin(async (tx) => {
    const [row] = await tx<{ id: number }[]>`
      insert into gallery_images (space_id, uploaded_by, caption, blur, secret, secret_password)
      values (${spaceId}, ${user.id}, ${c.caption}, ${blur}, ${s.secret ?? false}, ${s.password ?? null})
      returning id`;
    await tx`
      insert into gallery_photos (image_id, position, image, width, height)
      values (${row.id}, 0, ${p.photo.data}, ${p.photo.width}, ${p.photo.height})`;
    if (logIds.length) {
      await tx`
        insert into gallery_image_logs (image_id, log_id)
        select ${row.id}, id from logs where id = any(${logIds}::int[])`;
    }
    await linkTags(tx, spaceId, row.id, t.names);
    return row.id;
  });
  refresh();
  return { ok: Date.now(), id };
}

/** 게시물에 이미지를 한 장 더 붙인다. 올린 사람만 가능. */
export async function addGalleryPhoto(form: FormData): Promise<GalleryFormState> {
  const user = await requireUser();
  const imageId = Number(form.get("imageId"));
  if (!Number.isInteger(imageId)) return { error: "잘못된 요청입니다." };
  const p = await readPhoto(form.get("image"));
  if ("error" in p) return { error: p.error };

  const error = await sql.begin(async (tx) => {
    const [post] = await tx`select 1 from gallery_images where id = ${imageId} and uploaded_by = ${user.id} for update`;
    if (!post) return "올린 사람만 이미지를 더할 수 있습니다.";
    const [{ count, next }] = await tx<{ count: number; next: number }[]>`
      select count(*)::int as count, coalesce(max(position) + 1, 0)::int as next from gallery_photos where image_id = ${imageId}`;
    if (count >= GALLERY_PHOTOS_MAX) return `한 게시물에는 이미지를 ${GALLERY_PHOTOS_MAX}장까지 담을 수 있습니다.`;
    await tx`
      insert into gallery_photos (image_id, position, image, width, height)
      values (${imageId}, ${next}, ${p.photo.data}, ${p.photo.width}, ${p.photo.height})`;
    return null;
  });
  if (error) return { error };
  refresh();
  return { ok: Date.now() };
}

/** 게시물에서 이미지 한 장을 뺀다. 마지막 한 장은 빼지 않고 게시물을 지우게 한다. */
export async function deleteGalleryPhoto(photoId: number): Promise<GalleryFormState> {
  const user = await requireUser();
  if (!Number.isInteger(photoId)) return { error: "잘못된 요청입니다." };
  const error = await sql.begin(async (tx) => {
    const [row] = await tx<{ image_id: number; uploaded_by: number | null }[]>`
      select p.image_id, g.uploaded_by from gallery_photos p join gallery_images g on g.id = p.image_id
      where p.id = ${photoId} for update of g`;
    if (!row || row.uploaded_by !== user.id) return "올린 사람만 이미지를 뺄 수 있습니다.";
    const [{ count }] = await tx<{ count: number }[]>`
      select count(*)::int as count from gallery_photos where image_id = ${row.image_id}`;
    if (count <= 1) return "마지막 한 장은 뺄 수 없습니다. 게시물을 삭제하세요.";
    await tx`delete from gallery_photos where id = ${photoId}`;
    return null;
  });
  if (error) return { error };
  refresh();
  return { ok: Date.now() };
}

/** 설명, 이어진 로그, 태그, 미리보기 필터, 비밀글은 로그처럼 누구나 고칠 수 있다. */
export async function updateGalleryImage(
  id: number,
  input: {
    caption: string;
    logIds: number[];
    tags: string[];
    blur: boolean;
    secret: { secret: boolean; password: string; clear: boolean };
  },
): Promise<GalleryFormState> {
  await requireUser();
  if (!Number.isInteger(id) || !Array.isArray(input?.logIds) || !Array.isArray(input?.tags)) return { error: "잘못된 요청입니다." };
  const c = readCaption(input.caption);
  if ("error" in c) return { error: c.error };
  const logIds = readLogIds(input.logIds);
  const t = readTags(input.tags);
  if ("error" in t) return { error: t.error };
  const si = input.secret;
  const s = await readSecretForm({
    get: (k) =>
      ({ secret: si?.secret === true ? "on" : null, secretPassword: si?.password, secretPasswordClear: si?.clear === true ? "on" : null })[k],
  });
  if ("error" in s) return { error: s.error };

  const found = await sql.begin(async (tx) => {
    const [row] = await tx<{ space_id: number }[]>`
      update gallery_images set caption = ${c.caption}, blur = ${input.blur === true},
        secret = ${s.secret ?? tx`secret`}, secret_password = ${s.password === undefined ? tx`secret_password` : s.password}
      where id = ${id} returning space_id`;
    if (!row) return false;
    // 비밀번호가 바뀌었으면 전에 맞힌 사람도 다시 입력해야 한다
    if (s.password !== undefined) await tx`delete from secret_unlocks where kind = 'gallery' and post_id = ${id}`;
    await tx`delete from gallery_image_logs where image_id = ${id} and log_id <> all(${logIds}::int[])`;
    if (logIds.length) {
      await tx`
        insert into gallery_image_logs (image_id, log_id)
        select ${id}, id from logs where id = any(${logIds}::int[])
        on conflict do nothing`;
    }
    await tx`
      delete from gallery_image_tags
      where image_id = ${id}
        and tag_id not in (select id from gallery_tags where space_id = ${row.space_id} and name = any(${t.names}::text[]))`;
    await linkTags(tx, row.space_id, id, t.names);
    return true;
  });
  if (!found) return { error: "이미지를 찾을 수 없습니다." };
  refresh();
  return { ok: Date.now() };
}

/** 게시물에 이모지 반응을 단다. 누구나 가능하고, 같은 반응을 다시 누르면 뺀다. */
export async function toggleGalleryReaction(id: number, key: string): Promise<GalleryFormState> {
  // 방문자도 반응을 단다 (actorId 가 음수). 가린 게시물을 볼 수 없는 방문자에게는 없는 게시물이다.
  const viewer = await requireViewer("gallery");
  if (!Number.isInteger(id) || !isReactionKey(key)) return { error: "잘못된 요청입니다." };
  const [found] = await sql<{ blur: boolean }[]>`select blur from gallery_images where id = ${id}`;
  if (!found || (found.blur && !viewer.showBlurred) || !(await canViewItem(viewer, "gallery", id))) {
    return { error: "이미지를 찾을 수 없습니다." };
  }
  if (!(await canReadPost("gallery", id))) return { error: "이미지를 찾을 수 없습니다." };
  const actor = await actingId(viewer);
  if (actor === null) return { error: "요청이 너무 많습니다. 잠시 뒤에 다시 시도하세요." };
  await toggleReaction(sql, actor, "gallery_image_id", id, key);
  refresh();
  return { ok: Date.now() };
}

/** 삭제는 올린 사람만 가능 */
export async function deleteGalleryImage(id: number): Promise<GalleryFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = await sql`delete from gallery_images where id = ${id} and uploaded_by = ${user.id}`;
  if (r.count === 0) return { error: "올린 사람만 삭제할 수 있습니다." };
  refresh();
  return { ok: Date.now() };
}

// ---------- 태그 이름 바꾸기 (태그 줄의 연필 버튼) ----------
// 태그는 이름 하나로 이미지와 이어져 있어서, 이름만 바꾸면 그 태그가 붙은 이미지에 모두 반영된다.

export async function renameGalleryTag(id: number, name: string): Promise<{ error?: string }> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = normalizeTag(String(name ?? ""));
  if (!n) return { error: "이름을 쓰세요." };
  if (n.length > GALLERY_TAG_MAX) return { error: `태그는 ${GALLERY_TAG_MAX}자까지 쓸 수 있습니다.` };
  const [taken] = await sql`
    select 1 from gallery_tags where name = ${n} and id <> ${id}
      and space_id = (select space_id from gallery_tags where id = ${id})`;
  if (taken) return { error: "같은 이름의 태그가 있습니다." };
  const r = await sql`update gallery_tags set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "태그를 찾을 수 없습니다." };
  refresh();
  return {};
}
