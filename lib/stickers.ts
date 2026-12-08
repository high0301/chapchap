/*
  배포용: 스티커 장식. 그리드와 상관없이 화면 어디에든 붙이는 이미지다.
  붙이는 방식은 두 가지다 (pin):
  - fixed: 화면(뷰포트) 기준 자리. 스크롤해도 그 자리에 있다 (배경처럼 고정).
  - scroll: 본문 기준 자리. 글과 함께 스크롤된다 (본문 맨 위에서 몇 px 아래인지로 둔다).
  이미지 파일은 site_assets 의 sticker_<id> 에 두고, 여기에는 자리·크기·회전만 둔다 (site_settings.stickers).
  편집은 회원이 페이지 위에서 바로 한다 (app/(main)/stickers.tsx).
*/

import { PAGE_BG_KEY_RE } from "./home-design";

/** 스티커를 붙일 곳: 모든 페이지(all) 또는 한 페이지 (lib/home-design.ts pageBgKey 와 같은 키) */
export const STICKER_ALL = "all";
/** 글 뒤(back: 배경 위, 본문 아래) / 글 앞(front: 본문 위, 사이드바 아래. 눌리지 않아 아래를 가로막지 않는다) */
export const STICKER_LAYERS = [
  { key: "back", name: "글 뒤" },
  { key: "front", name: "글 앞" },
] as const;
export type StickerLayer = (typeof STICKER_LAYERS)[number]["key"];
export const STICKER_PINS = [
  { key: "fixed", name: "화면에 고정" },
  { key: "scroll", name: "글과 함께 스크롤" },
] as const;
export type StickerPin = (typeof STICKER_PINS)[number]["key"];
/** 글과 함께 스크롤되는 스티커의 세로 자리 상한 (px) */
export const STICKER_SCROLL_Y_MAX = 50000;

export type Sticker = {
  id: string;
  /** 이미지를 올린 시각 (주소 ?v= 로 캐시를 새로 받게) */
  v: number;
  page: string;
  pin: StickerPin;
  /** 스티커 가운데의 가로 자리: 화면(fixed)·본문(scroll) 폭에 대한 % (0~100) */
  x: number;
  /** 세로 자리. fixed: 화면 높이에 대한 % (0~100) / scroll: 본문 맨 위에서의 px */
  y: number;
  /** 넓은 화면(1440px)에서의 폭(px). 좁은 화면에서는 화면 폭에 맞춰 줄어든다 (절반까지). */
  w: number;
  /** 회전(도, -180~180) */
  rot: number;
  layer: StickerLayer;
  /** 휴대폰(좁은 화면)에서도 보일지 */
  mobile: boolean;
};

export const STICKERS_MAX = 40;
export const STICKER_W_MIN = 24;
export const STICKER_W_MAX = 640;
export const STICKER_MAX_BYTES = 5 * 1024 * 1024;
export const STICKER_ID_RE = /^[a-z0-9]{1,20}$/;
export const stickerAssetKey = (id: string) => `sticker_${id}`;
export const stickerUrl = (s: Pick<Sticker, "id" | "v">) => `/site-asset/${stickerAssetKey(s.id)}?v=${s.v}`;
/** 이 페이지에 보일 스티커인지 */
export const stickerOnPage = (s: Pick<Sticker, "page">, page: string) => s.page === STICKER_ALL || s.page === page;

/** 화면 폭에 따라 줄어드는 폭 (CSS) */
export const stickerWidthCss = (w: number) => `min(${w}px, max(${Math.round(w / 2)}px, ${((w / 1440) * 100).toFixed(3)}vw))`;

const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** 저장값·편집 화면에서 온 목록을 검사한다. 모르는 값은 버리고 범위 밖 숫자는 끝값으로 맞춘다. */
export function normalizeStickers(raw: unknown): Sticker[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Sticker[] = [];
  for (const item of raw.slice(0, STICKERS_MAX)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" && STICKER_ID_RE.test(r.id) && !seen.has(r.id) ? r.id : null;
    const v = typeof r.v === "number" && Number.isInteger(r.v) && r.v > 0 ? r.v : null;
    if (!id || !v) continue;
    seen.add(id);
    const page = typeof r.page === "string" && (r.page === STICKER_ALL || PAGE_BG_KEY_RE.test(r.page)) ? r.page : STICKER_ALL;
    const pin = STICKER_PINS.find((p) => p.key === r.pin)?.key ?? "fixed";
    out.push({
      id,
      v,
      page,
      pin,
      x: round(num(r.x, 0, 100, 50)),
      y: pin === "fixed" ? round(num(r.y, 0, 100, 50)) : Math.round(num(r.y, 0, STICKER_SCROLL_Y_MAX, 200)),
      w: Math.round(num(r.w, STICKER_W_MIN, STICKER_W_MAX, 160)),
      rot: Math.round(num(r.rot, -180, 180, 0)),
      layer: STICKER_LAYERS.find((l) => l.key === r.layer)?.key ?? "back",
      mobile: r.mobile !== false,
    });
  }
  return out;
}
