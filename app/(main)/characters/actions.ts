"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  AVATAR_MAX_BYTES,
  PORTRAIT_MAX_BYTES,
  normalizeAvatar,
  normalizePortrait,
  sniffImage,
} from "@/lib/image";
import { CHARACTER_IMAGE_KEYWORD_MAX, CHARACTER_IMAGES_MAX, PROFILE_LIMITS } from "@/lib/types";

export type CharacterFormState = { error?: string; ok?: number };

type Image = { data: Buffer; type: "image/webp" };

async function readImage(
  form: FormData,
  field: string,
  maxBytes: number,
  normalize: (b: Buffer) => Promise<Image>,
): Promise<Image | null | { error: string }> {
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > maxBytes) return { error: `이미지는 ${maxBytes / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    return await normalize(raw);
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
}

/** 빈 칸은 null. 길이 초과면 에러 메시지. */
function readText(form: FormData, field: keyof typeof PROFILE_LIMITS, label: string) {
  const value = String(form.get(field) ?? "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (value.length > PROFILE_LIMITS[field]) return { error: `${label}은(는) ${PROFILE_LIMITS[field]}자까지 쓸 수 있습니다.` };
  return { value: value || null };
}

/** 저장 후 돌아갈 곳. 프로필에서 왔으면 그 슬롯에 새 캐릭터를 띄운다. */
function nextUrl(form: FormData, id: number) {
  const slot = String(form.get("slot") ?? "");
  if (slot !== "l" && slot !== "r") return "/characters";
  const other = slot === "l" ? "r" : "l";
  const keep = String(form.get("keep") ?? "");
  // 배포용: 어느 프로필 게시판에서 왔는지
  const space = String(form.get("space") ?? "");
  const s = /^\d{1,9}$/.test(space) ? `&s=${space}` : "";
  return `/profile?${slot}=${id}${/^\d{1,9}$/.test(keep) ? `&${other}=${keep}` : ""}${s}`;
}

export async function saveCharacter(_prev: CharacterFormState, form: FormData): Promise<CharacterFormState> {
  const user = await requireUser();

  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > PROFILE_LIMITS.name) return { error: "이름은 1~40자로 입력하세요." };

  const fields = {
    shortName: readText(form, "shortName", "노출되는 이름"),
    age: readText(form, "age", "나이"),
    gender: readText(form, "gender", "성별"),
    height: readText(form, "height", "키"),
    appearance: readText(form, "appearance", "외관"),
    description: readText(form, "description", "자유 서술"),
  };
  for (const f of Object.values(fields)) if ("error" in f) return { error: f.error };
  const v = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, (f as { value: string | null }).value])) as Record<
    keyof typeof fields,
    string | null
  >;

  const avatar = await readImage(form, "avatar", AVATAR_MAX_BYTES, normalizeAvatar);
  if (avatar && "error" in avatar) return { error: avatar.error };
  const portrait = await readImage(form, "portrait", PORTRAIT_MAX_BYTES, normalizePortrait);
  if (portrait && "error" in portrait) return { error: portrait.error };
  const removeAvatar = form.get("removeAvatar") === "on";
  const removePortrait = form.get("removePortrait") === "on";

  const rawId = String(form.get("id") ?? "");
  let id: number;
  if (rawId) {
    if (!/^\d{1,9}$/.test(rawId)) return { error: "잘못된 요청입니다." };
    // 내 캐릭터만 수정할 수 있다. 이미지는 새로 올렸거나 지우기를 고른 경우에만 바꾼다.
    const [row] = await sql<{ id: number }[]>`
      update characters set
        name = ${name}, short_name = ${v.shortName}, age = ${v.age}, gender = ${v.gender}, height = ${v.height},
        appearance = ${v.appearance}, description = ${v.description},
        avatar = ${avatar ? sql`${avatar.data}` : removeAvatar ? sql`null` : sql`avatar`},
        avatar_type = ${avatar ? sql`${avatar.type}` : removeAvatar ? sql`null` : sql`avatar_type`},
        portrait = ${portrait ? sql`${portrait.data}` : removePortrait ? sql`null` : sql`portrait`},
        portrait_type = ${portrait ? sql`${portrait.type}` : removePortrait ? sql`null` : sql`portrait_type`},
        updated_at = now()
      where id = ${Number(rawId)} and owner_id = ${user.id} and deleted_at is null
      returning id`;
    if (!row) return { error: "수정할 수 없는 캐릭터입니다." };
    id = row.id;
  } else {
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from characters where owner_id = ${user.id} and deleted_at is null`;
    if (count >= 100) return { error: "캐릭터는 100개까지 만들 수 있습니다." };
    const [row] = await sql<{ id: number }[]>`
      insert into characters
        (owner_id, name, short_name, age, gender, height, appearance, description, avatar, avatar_type, portrait, portrait_type)
      values
        (${user.id}, ${name}, ${v.shortName}, ${v.age}, ${v.gender}, ${v.height}, ${v.appearance}, ${v.description},
         ${avatar?.data ?? null}, ${avatar?.type ?? null}, ${portrait?.data ?? null}, ${portrait?.type ?? null})
      returning id`;
    id = row.id;
  }
  redirect(nextUrl(form, id));
}

export async function deleteCharacter(id: number): Promise<CharacterFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };

  const ok = await sql.begin(async (tx) => {
    const [mine] = await tx`
      select 1 from characters where id = ${id} and owner_id = ${user.id} and deleted_at is null for update`;
    if (!mine) return false;
    const [used] = await tx`select 1 from posts where character_id = ${id} limit 1`;
    if (used) {
      // 글에 쓰인 캐릭터는 숨기기만 한다. 로그에서도 빠지므로 더는 이 캐릭터로 쓸 수 없다.
      await tx`update characters set deleted_at = now() where id = ${id}`;
      await tx`delete from log_characters where character_id = ${id}`;
    } else {
      await tx`delete from characters where id = ${id}`;
    }
    return true;
  });
  if (!ok) return { error: "삭제할 수 없는 캐릭터입니다." };
  refresh();
  return { ok: Date.now() };
}

// ---------- 추가 이미지 (표정·포즈) ----------
// 큰 이미지 여러 장을 한 번에 보내면 요청 크기 제한에 걸리므로, 한 장씩 따로 올린다.

function readKeyword(raw: FormDataEntryValue | null) {
  const keyword = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!keyword) return { error: "상태 키워드를 입력하세요." };
  if (keyword.length > CHARACTER_IMAGE_KEYWORD_MAX) return { error: `키워드는 ${CHARACTER_IMAGE_KEYWORD_MAX}자까지 쓸 수 있습니다.` };
  return { keyword };
}

async function ownsCharacter(characterId: number, userId: number) {
  const [row] = await sql`select 1 from characters where id = ${characterId} and owner_id = ${userId} and deleted_at is null`;
  return !!row;
}

export async function addCharacterImage(_prev: CharacterFormState, form: FormData): Promise<CharacterFormState> {
  const user = await requireUser();
  const characterId = Number(form.get("characterId"));
  if (!Number.isInteger(characterId) || !(await ownsCharacter(characterId, user.id))) {
    return { error: "수정할 수 없는 캐릭터입니다." };
  }
  const kind = form.get("kind");
  if (kind !== "standing" && kind !== "profile") return { error: "스탠딩/프로필을 고르세요." };
  const k = readKeyword(form.get("keyword"));
  if ("error" in k) return { error: k.error };

  const image =
    kind === "profile"
      ? await readImage(form, "image", AVATAR_MAX_BYTES, normalizeAvatar)
      : await readImage(form, "image", PORTRAIT_MAX_BYTES, normalizePortrait);
  if (!image) return { error: "이미지를 고르세요." };
  if ("error" in image) return { error: image.error };

  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from character_images where character_id = ${characterId}`;
  if (count >= CHARACTER_IMAGES_MAX) return { error: `추가 이미지는 ${CHARACTER_IMAGES_MAX}장까지 등록할 수 있습니다.` };

  const [row] = await sql`
    insert into character_images (character_id, kind, keyword, image, crop_x)
    values (${characterId}, ${kind}, ${k.keyword}, ${image.data}, ${readCropX(form.get("cropX"))})
    on conflict (character_id, kind, keyword) do nothing
    returning id`;
  if (!row) return { error: `이미 같은 키워드의 ${kind === "profile" ? "프로필" : "스탠딩"} 이미지가 있습니다.` };
  refresh();
  return { ok: Date.now() };
}

export async function renameCharacterImage(id: number, keyword: string): Promise<CharacterFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const k = readKeyword(keyword);
  if ("error" in k) return { error: k.error };
  try {
    const [row] = await sql`
      update character_images ci set keyword = ${k.keyword}
      from characters c
      where ci.id = ${id} and c.id = ci.character_id and c.owner_id = ${user.id} and c.deleted_at is null
      returning ci.id`;
    if (!row) return { error: "수정할 수 없는 이미지입니다." };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "이미 같은 키워드가 있습니다." };
    throw e;
  }
  refresh();
  return { ok: Date.now() };
}

/** 배포용: 스탠딩의 모바일 자르기 가로 위치(0~100). 잘못된 값은 가운데로. */
function readCropX(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50;
}

/** 배포용: 등록한 스탠딩의 모바일 자르기 가로 위치를 바꾼다. */
export async function updateCharacterImageCrop(id: number, cropX: number): Promise<CharacterFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const [row] = await sql`
    update character_images ci set crop_x = ${readCropX(cropX)}
    from characters c
    where ci.id = ${id} and ci.kind = 'standing' and c.id = ci.character_id and c.owner_id = ${user.id} and c.deleted_at is null
    returning ci.id`;
  if (!row) return { error: "수정할 수 없는 이미지입니다." };
  refresh();
  return { ok: Date.now() };
}

/** 지운 이미지를 쓴 글은 기본 이미지로 돌아간다. */
export async function deleteCharacterImage(id: number): Promise<CharacterFormState> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = await sql`
    delete from character_images ci using characters c
    where ci.id = ${id} and c.id = ci.character_id and c.owner_id = ${user.id}`;
  if (r.count === 0) return { error: "삭제할 수 없는 이미지입니다." };
  refresh();
  return { ok: Date.now() };
}
