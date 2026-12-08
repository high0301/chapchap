import "server-only";
import { cache } from "react";
import sharp from "sharp";
import { sql } from "./db";
import { normalizeSettings, type SiteSettings } from "./site-settings-shared";
import { PAGE_BG_KEY_RE } from "./home-design";
import { STICKER_ID_RE } from "./stickers";

export type SiteSettingsWithLogo = SiteSettings & {
  /** 올린 로고가 바뀔 때마다 달라지는 값 (주소 뒤 ?v= 로 붙여 캐시를 새로 받게 한다). 올린 로고가 없으면 null. */
  logoVersion: number | null;
  /** 홈 배경·대표 이미지 버전 (없으면 null) */
  homeBgVersion: number | null;
  homeImageVersion: number | null;
  /** 링크 미리보기 이미지 버전 (없으면 null) */
  ogImageVersion: number | null;
  /** 올린 글꼴 버전 (없으면 null) */
  fontVersion: number | null;
};

const assetVersion = (key: string) =>
  sql`(select floor(extract(epoch from a.updated_at) * 1000)::bigint from site_assets a where a.key = ${key})`;

/** 사이트 설정 (요청마다 한 번 읽는다). 빌드 때는 DB 가 없으므로 요청 시점에만 부른다. */
export const getSiteSettings = cache(async (): Promise<SiteSettingsWithLogo> => {
  const [row] = await sql<
    { data: unknown; logo_version: string | null; bg_version: string | null; image_version: string | null; og_version: string | null; font_version: string | null }[]
  >`
    select s.data,
      ${assetVersion("logo")} as logo_version,
      ${assetVersion("home_bg")} as bg_version,
      ${assetVersion("home_image")} as image_version,
      ${assetVersion("og_image")} as og_version,
      ${assetVersion(FONT_KEY)} as font_version
    from site_settings s where s.id = 1`;
  const v = (x: string | null | undefined) => (x ? Number(x) : null);
  return {
    ...normalizeSettings(row?.data),
    logoVersion: v(row?.logo_version),
    homeBgVersion: v(row?.bg_version),
    homeImageVersion: v(row?.image_version),
    ogImageVersion: v(row?.og_version),
    fontVersion: v(row?.font_version),
  };
});

export async function saveSiteSettings(s: SiteSettings) {
  await sql`
    insert into site_settings (id, data, updated_at) values (1, ${sql.json(s)}, now())
    on conflict (id) do update set data = excluded.data, updated_at = now()`;
}

// ---------- 로고 ----------

export const LOGO_MAX_BYTES = 4 * 1024 * 1024;
const LOGO_SIZE = 512;

/**
 * 올린 로고를 512px 정사각 PNG 로 다시 인코딩한다. 비율은 그대로 두고 남는 곳은 투명하게 채운다.
 * 메타데이터는 버리고, 움직이는 이미지는 첫 장만 쓴다.
 */
export async function normalizeLogo(input: Buffer) {
  return sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(LOGO_SIZE, LOGO_SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

export async function getLogo() {
  const [row] = await sql<{ data: Buffer }[]>`select data from site_assets where key = 'logo'`;
  return row?.data ?? null;
}

export async function saveLogo(png: Buffer) {
  await sql`
    insert into site_assets (key, data, updated_at) values ('logo', ${png}, now())
    on conflict (key) do update set data = excluded.data, updated_at = now()`;
}

export async function deleteLogo() {
  await sql`delete from site_assets where key = 'logo'`;
}

// ---------- 글꼴 ----------

/** Settings → Site 에서 올린 글꼴 파일 (한 개). 받은 그대로 저장하고 /site-font 로 내려 준다. */
export const FONT_KEY = "font";
export const FONT_MAX_BYTES = 20 * 1024 * 1024;

const FONT_TYPES = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" } as const;

/** 파일 앞부분으로 글꼴 종류를 알아낸다 (확장자는 믿지 않는다). 글꼴이 아니면 null */
export function sniffFont(buf: Buffer) {
  if (buf.length < 12) return null;
  const tag = buf.toString("latin1", 0, 4);
  if (tag === "wOF2") return FONT_TYPES.woff2;
  if (tag === "wOFF") return FONT_TYPES.woff;
  if (tag === "OTTO") return FONT_TYPES.otf;
  if (tag === "true" || buf.readUInt32BE(0) === 0x00010000) return FONT_TYPES.ttf;
  return null;
}

// ---------- 링크 미리보기 이미지 (og:image) ----------

export const OG_IMAGE_KEY = "og_image";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

/**
 * 링크 미리보기 이미지는 1200×630 으로 가운데를 맞춰 잘라 JPEG 로 다시 인코딩한다.
 * WebP 는 미리보기를 못 그리는 메신저가 있어 JPEG 로 둔다. 메타데이터는 버린다.
 */
export async function normalizeOgImage(input: Buffer) {
  return sharp(input, { limitInputPixels: 60_000_000 })
    .rotate()
    .resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, { fit: "cover" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}

// ---------- 홈 이미지 (배경 / 대표) ----------

export const HOME_ASSET_KEYS = ["home_bg", "home_image"] as const;
/** 홈 배경(home_bg)·대표 이미지(home_image)·카드 이미지(home_block_<카드 id>) */
export type HomeAssetKey = string;
export const isHomeAssetKey = (k: unknown): k is HomeAssetKey =>
  typeof k === "string" &&
  (HOME_ASSET_KEYS.some((x) => x === k) || /^home_block_[a-z0-9]{1,20}$/.test(k) || isPageBgAssetKey(k) || isStickerAssetKey(k));
/** 스티커 이미지 (sticker_<id>, lib/stickers.ts) */
export const isStickerAssetKey = (k: string) => k.startsWith("sticker_") && STICKER_ID_RE.test(k.slice("sticker_".length));
/** 페이지별 배경 이미지 (page_bg_<페이지 키>, lib/home-design.ts pageBgKey) */
const isPageBgAssetKey = (k: string) => k.startsWith("page_bg_") && PAGE_BG_KEY_RE.test(k.slice("page_bg_".length));
export const HOME_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** 홈 이미지는 WebP 로 다시 인코딩한다. 배경은 넓게(2400px), 나머지는 1600px 까지. 메타데이터는 버린다. */
export async function normalizeHomeImage(key: HomeAssetKey, input: Buffer) {
  // 스티커는 투명한 곳을 살린 채(WebP 는 투명도를 담는다) 800px 까지
  const width = key === "home_bg" || key.startsWith("page_bg_") ? 2400 : isStickerAssetKey(key) ? 800 : 1600;
  return sharp(input, { limitInputPixels: 60_000_000 })
    .rotate()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

export async function getAsset(key: string) {
  const [row] = await sql<{ data: Buffer }[]>`select data from site_assets where key = ${key}`;
  return row?.data ?? null;
}

export async function saveAsset(key: string, data: Buffer) {
  await sql`
    insert into site_assets (key, data, updated_at) values (${key}, ${data}, now())
    on conflict (key) do update set data = excluded.data, updated_at = now()`;
}

export async function deleteAsset(key: string) {
  await sql`delete from site_assets where key = ${key}`;
}

/** 목록에 없는 스티커 이미지를 지운다 */
export async function pruneStickerAssets(keep: string[]) {
  await sql`delete from site_assets where key like 'sticker\\_%' and key <> all(${keep}::text[])`;
}

/** 지금 카드에 없는 카드 이미지를 지운다 */
export async function pruneBlockAssets(keep: string[]) {
  // LIKE 에서 _ 는 아무 글자 한 개라서, 글자 그대로 찾도록 \_ 로 쓴다 (JS 문자열 안이라 \\_)
  await sql`delete from site_assets where key like 'home\\_block\\_%' and key <> all(${keep}::text[])`;
}

// ---------- 메뉴 아이콘 (배포용, 게시판마다 하나) ----------

export const MENU_ICON_MAX_BYTES = 512 * 1024;
export const menuIconKey = (spaceId: number) => `menu_icon_${spaceId}`;

/** SVG 글자인지 (XML 선언·주석·DOCTYPE 뒤에 <svg 가 오는지) */
export function isSvg(buf: Buffer) {
  const head = buf.subarray(0, 4096).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(head);
}

/**
 * 메뉴 아이콘: SVG 는 받은 그대로 둔다 (/menu-icon 이 sandbox 로 내보내고 화면은 CSS 그림으로만 쓴다).
 * 그림 파일은 128px 안으로 줄인 PNG 로 다시 인코딩한다 (투명한 곳은 그대로).
 */
export async function normalizeMenuIcon(input: Buffer) {
  if (isSvg(input)) return input;
  return sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 }, withoutEnlargement: true })
    .png()
    .toBuffer();
}

/** 게시판 id → 아이콘 버전 (?v=) */
/** 페이지별로 따로 올린 배경 이미지의 버전 (키: 페이지 키) */
export async function pageBgVersions() {
  const rows = await sql<{ key: string; v: string }[]>`
    select key, floor(extract(epoch from updated_at) * 1000)::bigint as v from site_assets where key like 'page\\_bg\\_%'`;
  return Object.fromEntries(rows.map((r) => [r.key.slice("page_bg_".length), Number(r.v)])) as Record<string, number>;
}

export async function menuIconVersions() {
  // LIKE 에서 _ 는 아무 글자 한 개라서, 글자 그대로 찾도록 \_ 로 쓴다 (JS 문자열 안이라 \\_)
  const rows = await sql<{ key: string; v: string }[]>`
    select key, floor(extract(epoch from updated_at) * 1000)::bigint as v from site_assets where key like 'menu\\_icon\\_%'`;
  return new Map(rows.map((r) => [Number(r.key.slice("menu_icon_".length)), Number(r.v)]));
}
