"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sniffImage } from "@/lib/image";
import {
  deleteAsset,
  deleteLogo,
  FONT_KEY,
  FONT_MAX_BYTES,
  getSiteSettings,
  HOME_IMAGE_MAX_BYTES,
  isHomeAssetKey,
  normalizeHomeImage,
  normalizeOgImage,
  OG_IMAGE_KEY,
  pruneBlockAssets,
  saveAsset,
  LOGO_MAX_BYTES,
  normalizeLogo,
  saveLogo,
  saveSiteSettings,
  sniffFont,
} from "@/lib/site-settings";
import { blockAssetKey } from "@/lib/home-design";
import { normalizeSettings } from "@/lib/site-settings-shared";
import { savePublicSite } from "@/lib/visitor";

/** 사이트 제목·설명·홈 문구·테마 색 저장 (배포용). 회원 누구나 바꿀 수 있는 공용 설정이다. */
export async function saveSite(form: FormData): Promise<{ error?: string }> {
  await requireUser();
  const get = (k: string) => String(form.get(k) ?? "");
  const current = await getSiteSettings();
  // 테마는 폼이 JSON 한 덩이로 보낸다. 값 검사는 normalizeSettings 가 한다.
  let theme: unknown;
  try {
    theme = JSON.parse(get("theme"));
  } catch {
    return { error: "테마 값을 읽을 수 없습니다." };
  }
  // 이 폼에 없는 값(로고 칠하기, 홈 꾸미기, 비밀글, 공개 사이트)은 지금 값을 그대로 둔다.
  const settings = normalizeSettings({
    ...current,
    title: get("title"),
    description: get("description"),
    homeName: get("homeName"),
    homeText: get("homeText"),
    homeSince: get("homeSince") || null,
    theme,
  });
  await saveSiteSettings(settings);
  refresh();
  return {};
}

/** 테마 세부 편집(/settings/theme): 컴포넌트별 값과 사이드바 위치만 바꾸고 나머지 테마는 그대로 둔다. 값 검사는 normalizeSettings 가 한다. */
export async function saveThemeDetail(components: unknown, layout: unknown): Promise<{ error?: string }> {
  await requireUser();
  const current = await getSiteSettings();
  await saveSiteSettings(normalizeSettings({ ...current, theme: { ...current.theme, components, layout } }));
  refresh();
  return {};
}

// ---------- 글꼴 ----------

/** 글꼴 파일을 올린다 (WOFF2·WOFF·TTF·OTF, 받은 그대로 저장). 테마에서 "올린 글꼴"을 골라야 화면에 쓰인다. */
export async function uploadFont(form: FormData): Promise<{ error?: string; version?: number }> {
  await requireUser();
  const file = form.get("font");
  if (!(file instanceof File) || file.size === 0) return { error: "글꼴 파일을 고르세요." };
  if (file.size > FONT_MAX_BYTES) return { error: "글꼴 파일은 20MB 이하만 올릴 수 있습니다." };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffFont(raw)) return { error: "WOFF2, WOFF, TTF, OTF 글꼴 파일만 올릴 수 있습니다." };
  await saveAsset(FONT_KEY, raw);
  refresh();
  return { version: (await getSiteSettings()).fontVersion ?? Date.now() };
}

/** 올린 글꼴을 지운다. "올린 글꼴"을 고른 테마는 프리텐다드로 보인다. */
export async function removeFont(): Promise<{ error?: string }> {
  await requireUser();
  await deleteAsset(FONT_KEY);
  refresh();
  return {};
}

// ---------- 로고 ----------

/** 로고 이미지를 올린다 (PNG·JPG·WEBP·GIF, 512px 정사각 PNG 로 다시 인코딩해 둔다). */
export async function uploadLogo(form: FormData): Promise<{ error?: string; version?: number }> {
  await requireUser();
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > LOGO_MAX_BYTES) return { error: "로고는 4MB 이하만 올릴 수 있습니다." };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    await saveLogo(await normalizeLogo(raw));
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  refresh();
  return { version: (await getSiteSettings()).logoVersion ?? Date.now() };
}

/** 올린 로고를 지우고 기본 로고로 돌아간다. */
export async function removeLogo(): Promise<{ error?: string }> {
  await requireUser();
  await deleteLogo();
  refresh();
  return {};
}

/** 올린 로고를 글자색으로 칠할지, 원래 색 그대로 쓸지. */
export async function setLogoTint(tint: boolean): Promise<{ error?: string }> {
  await requireUser();
  await saveSiteSettings(normalizeSettings({ ...(await getSiteSettings()), logoTint: tint }));
  refresh();
  return {};
}

// ---------- 링크 미리보기 이미지 ----------

/** 링크 미리보기 이미지(og:image)를 올린다. 1200×630 JPEG 로 잘라 다시 인코딩해 둔다. */
export async function uploadOgImage(form: FormData): Promise<{ error?: string; version?: number }> {
  await requireUser();
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > HOME_IMAGE_MAX_BYTES) return { error: "이미지는 10MB 이하만 올릴 수 있습니다." };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    await saveAsset(OG_IMAGE_KEY, await normalizeOgImage(raw));
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  refresh();
  return { version: (await getSiteSettings()).ogImageVersion ?? Date.now() };
}

/** 올린 링크 미리보기 이미지를 지운다 (홈 대표 이미지나 아이콘으로 돌아간다). */
export async function removeOgImage(): Promise<{ error?: string }> {
  await requireUser();
  await deleteAsset(OG_IMAGE_KEY);
  refresh();
  return {};
}

// ---------- 홈 꾸미기 ----------

/** 홈 레이아웃·배경 흐림/어둡기·블록 저장 */
export async function saveHome(design: unknown): Promise<{ error?: string }> {
  await requireUser();
  const current = await getSiteSettings();
  const next = normalizeSettings({ ...current, home: design });
  await saveSiteSettings(next);
  // 지운 카드의 이미지도 지운다
  await pruneBlockAssets(next.home.blocks.map((b) => blockAssetKey(b.id)));
  refresh();
  return {};
}

const isHomeKey = isHomeAssetKey;

/** 비밀글 기능 켜기/끄기. 회원 누구나 바꿀 수 있는 공용 설정이다. */
export async function saveSecretPosts(enabled: boolean): Promise<{ error?: string }> {
  await requireUser();
  if (typeof enabled !== "boolean") return { error: "잘못된 요청입니다." };
  const current = await getSiteSettings();
  await saveSiteSettings(normalizeSettings({ ...current, secretPosts: enabled }));
  refresh();
  return {};
}

/** 사이트 공개 여부. 회원 누구나 바꿀 수 있는 공용 설정이다. 비공개로 바꾸면 코드 없이 들어와 있던 사람은 끊긴다. */
export async function setPublicSite(enabled: boolean): Promise<{ error?: string }> {
  await requireUser();
  if (typeof enabled !== "boolean") return { error: "잘못된 요청입니다." };
  await savePublicSite(enabled);
  refresh();
  return {};
}

/** 홈 배경(home_bg)·대표 이미지(home_image)·카드 이미지(home_block_<id>)를 올린다. WebP 로 다시 인코딩해 둔다. */
export async function uploadHomeImage(form: FormData): Promise<{ error?: string; version?: number }> {
  await requireUser();
  const key = form.get("key");
  if (!isHomeKey(key)) return { error: "잘못된 요청입니다." };
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > HOME_IMAGE_MAX_BYTES) return { error: "이미지는 10MB 이하만 올릴 수 있습니다." };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    await saveAsset(key, await normalizeHomeImage(key, raw));
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  refresh();
  return { version: Date.now() };
}

export async function removeHomeImage(key: string): Promise<{ error?: string }> {
  await requireUser();
  if (!isHomeKey(key)) return { error: "잘못된 요청입니다." };
  await deleteAsset(key);
  refresh();
  return {};
}
