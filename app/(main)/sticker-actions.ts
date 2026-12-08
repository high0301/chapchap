"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sniffImage } from "@/lib/image";
import { getSiteSettings, normalizeHomeImage, pruneStickerAssets, saveAsset, saveSiteSettings } from "@/lib/site-settings";
import { normalizeSettings } from "@/lib/site-settings-shared";
import { STICKER_ID_RE, STICKER_MAX_BYTES, stickerAssetKey } from "@/lib/stickers";

/**
 * 스티커 이미지 올리기 (배포용). 회원 누구나 꾸밀 수 있는 공용 설정이다.
 * 이미지만 올리고 목록에는 아직 넣지 않는다 — 편집을 저장(saveStickers)해야 화면에 남는다.
 */
export async function uploadSticker(form: FormData): Promise<{ error?: string; id?: string; v?: number }> {
  await requireUser();
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > STICKER_MAX_BYTES) return { error: "스티커 이미지는 5MB 이하만 올릴 수 있습니다." };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  const id = Math.random().toString(36).slice(2, 12);
  if (!STICKER_ID_RE.test(id)) return { error: "다시 시도해 주세요." };
  const key = stickerAssetKey(id);
  try {
    await saveAsset(key, await normalizeHomeImage(key, raw));
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  return { id, v: Date.now() };
}

/** 스티커 목록 저장. 목록에서 뺀 스티커(와 올리고 저장하지 않은 스티커)의 이미지는 지운다. */
export async function saveStickers(list: unknown): Promise<{ error?: string }> {
  await requireUser();
  const current = await getSiteSettings();
  const next = normalizeSettings({ ...current, stickers: list });
  await saveSiteSettings(next);
  await pruneStickerAssets(next.stickers.map((s) => stickerAssetKey(s.id)));
  refresh();
  return {};
}
