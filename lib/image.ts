import "server-only";
import sharp from "sharp";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const PORTRAIT_MAX_BYTES = 8 * 1024 * 1024;

export type ImageType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

// 확장자/Content-Type 대신 파일 시그니처로 판별한다. SVG 는 받지 않는다(XSS 위험).
export function sniffImage(buf: Buffer): ImageType | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  const gif = buf.toString("ascii", 0, 6);
  if (gif === "GIF87a" || gif === "GIF89a") return "image/gif";
  return null;
}

export { AVATAR_SIZES, PORTRAIT_WIDTHS } from "./types";
const STORED_SIZE = 512;

/**
 * 업로드 이미지를 512px 정사각 WebP 로 다시 인코딩해 저장한다.
 * - EXIF 회전 반영, 메타데이터(GPS 등) 제거, 이미지가 아닌 데이터가 섞인 파일도 걸러진다.
 * - 움직이는 GIF/WebP 는 움직임을 유지한다.
 */
export async function normalizeAvatar(input: Buffer) {
  const data = await sharp(input, { animated: true, limitInputPixels: 40_000_000 })
    .rotate()
    .resize(STORED_SIZE, STORED_SIZE, { fit: "cover", kernel: "lanczos3", withoutEnlargement: false })
    .webp({ quality: 90 })
    .toBuffer();
  return { data, type: "image/webp" as const };
}

/**
 * 표시 크기에 맞춰 고품질(lanczos3)로 줄인다. 브라우저가 큰 원본을 한 번에 줄이면
 * 얇은 선화가 계단처럼 깨지므로, 필요한 픽셀 크기로 서버에서 미리 만든다.
 */
export async function renderAvatar(input: Buffer, size: number) {
  return sharp(input, { animated: true })
    .resize(size, size, { fit: "cover", kernel: "lanczos3" })
    .webp({ quality: 90 })
    .toBuffer();
}

/**
 * 전신(스탠딩) 이미지: 자르지 않고 비율을 유지한 채 최대 1200x2400 안으로 줄여 저장한다.
 * 투명 배경(알파)은 WebP 에서도 그대로 유지된다.
 */
export async function normalizePortrait(input: Buffer) {
  const data = await sharp(input, { limitInputPixels: 60_000_000 })
    .rotate()
    .resize(1200, 2400, { fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  return { data, type: "image/webp" as const };
}

export async function renderPortrait(input: Buffer, width: number) {
  return sharp(input)
    .resize({ width, withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 88, alphaQuality: 100 })
    .toBuffer();
}

/** 투두 화면 아래에 작게 서는 캐릭터: 비율을 유지한 채 600x900 안으로 줄여 저장한다. */
export async function normalizeTodoCharacter(input: Buffer) {
  const data = await sharp(input, { limitInputPixels: 60_000_000 })
    .rotate()
    .resize(600, 900, { fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  return { data, type: "image/webp" as const };
}

/** 투두 선물: 50x50 으로 보이므로 2배(100x100) 정사각으로 잘라 저장한다. */
export async function normalizeTodoGift(input: Buffer) {
  const data = await sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(100, 100, { fit: "cover", kernel: "lanczos3" })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  return { data, type: "image/webp" as const };
}

/** 커스텀 이모지: 비율을 유지한 채 128x128 안으로 줄여 저장한다. 움직이는 GIF/WebP 는 움직임을 유지한다. */
export async function normalizeEmoji(input: Buffer) {
  const data = await sharp(input, { animated: true, limitInputPixels: 40_000_000 })
    .rotate()
    .resize(128, 128, { fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  return { data, type: "image/webp" as const };
}

/**
 * 직접 올리는 도장 그림. 64px 이하의 작은 그림은 도트 그림으로 보고 크기 그대로 PNG 로 둔다(화면에서 정수배로 키운다).
 * 그보다 크면 비율을 유지한 채 192x192 안으로 줄인다.
 */
export async function normalizeStamp(input: Buffer) {
  const img = sharp(input, { limitInputPixels: 40_000_000 }).rotate();
  const meta = await img.metadata();
  const pixel = Math.max(meta.width ?? 0, meta.height ?? 0) <= 64;
  const data = pixel
    ? await img.png().toBuffer()
    : await img
        .resize(192, 192, { fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
        .webp({ quality: 90, alphaQuality: 100 })
        .toBuffer();
  return { data, pixel, type: pixel ? ("image/png" as const) : ("image/webp" as const) };
}
