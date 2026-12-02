import "server-only";
import sharp from "sharp";
import { GALLERY_MAX_MB } from "./types";

export const GALLERY_MAX_BYTES = GALLERY_MAX_MB * 1024 * 1024;

/** 갤러리 원본: 비율을 유지한 채 긴 변 2400px 안으로 줄여 저장한다. 크기는 레이아웃 자리 잡기에 쓴다. */
export async function normalizeGallery(input: Buffer) {
  const { data, info } = await sharp(input, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize(2400, 2400, { fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** 표시 너비에 맞춰 고품질(lanczos3)로 줄인다. */
export async function renderGallery(input: Buffer, width: number) {
  return sharp(input)
    .resize({ width, withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 88, alphaQuality: 100 })
    .toBuffer();
}
