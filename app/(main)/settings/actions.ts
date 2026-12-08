"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { normalizeEmoji, sniffImage } from "@/lib/image";
import { CUSTOM_EMOJI_CATEGORY_MAX, CUSTOM_EMOJI_MAX_MB, CUSTOM_EMOJI_NAME_RE } from "@/lib/types";

export type EmojiResult = { error?: string; ok?: number };

const MAX_BYTES = CUSTOM_EMOJI_MAX_MB * 1024 * 1024;

function readFields(form: FormData): { name: string; category: string; big: boolean } | { error: string } {
  const name = String(form.get("name") ?? "").normalize("NFC").trim().toLowerCase();
  const category = String(form.get("category") ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!CUSTOM_EMOJI_NAME_RE.test(name)) return { error: "이름은 한글·영문 소문자·숫자·_ 로 32자까지 쓸 수 있습니다." };
  if (category.length > CUSTOM_EMOJI_CATEGORY_MAX) return { error: `분류는 ${CUSTOM_EMOJI_CATEGORY_MAX}자까지 쓸 수 있습니다.` };
  return { name, category, big: form.get("big") === "on" };
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";

// ---------- 커스텀 이모지 (회원 누구나 올리고, 올린 사람만 고치고 지운다) ----------

export async function addCustomEmoji(form: FormData): Promise<EmojiResult> {
  const user = await requireUser();
  const fields = readFields(form);
  if ("error" in fields) return fields;
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > MAX_BYTES) return { error: `이미지는 ${CUSTOM_EMOJI_MAX_MB}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  let image: Buffer;
  try {
    image = (await normalizeEmoji(raw)).data;
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  try {
    await sql`
      insert into custom_emojis (name, category, big, image, created_by)
      values (${fields.name}, ${fields.category}, ${fields.big}, ${image}, ${user.id})`;
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `:${fields.name}: 은 이미 있는 이름입니다.` };
    throw e;
  }
  refresh();
  return { ok: Date.now() };
}

export async function updateCustomEmoji(id: number, form: FormData): Promise<EmojiResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const fields = readFields(form);
  if ("error" in fields) return fields;
  try {
    const r = await sql`
      update custom_emojis set name = ${fields.name}, category = ${fields.category}, big = ${fields.big}
      where id = ${id} and created_by = ${user.id}`;
    if (r.count === 0) return { error: "올린 사람만 고칠 수 있습니다." };
  } catch (e) {
    if (isUniqueViolation(e)) return { error: `:${fields.name}: 은 이미 있는 이름입니다.` };
    throw e;
  }
  refresh();
  return { ok: Date.now() };
}

/** 지우면 그 이모지로 단 반응도 함께 지워진다. */
export async function deleteCustomEmoji(id: number): Promise<EmojiResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = await sql`delete from custom_emojis where id = ${id} and created_by = ${user.id}`;
  if (r.count === 0) return { error: "올린 사람만 지울 수 있습니다." };
  refresh();
  return { ok: Date.now() };
}
