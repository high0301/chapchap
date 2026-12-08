/*
  배포용: 홈 화면 꾸미기 (Settings → Home). 서버와 설정 화면이 같이 쓴다.
  배경·대표·카드 이미지 파일은 site_assets 에 두고(키 home_bg / home_image / home_block_<카드 id>), 여기에는 모양만 둔다.
*/

/** 메인 카드(대제목·문구·날짜 세기·대표 이미지)의 모양 */
export const HOME_LAYOUTS = [
  { key: "card", name: "카드", desc: "카드 위쪽에 대표 이미지, 아래에 대제목·문구." },
  { key: "hero", name: "큰 제목", desc: "상자 없이 큰 제목. 대표 이미지는 오른쪽에." },
  { key: "split", name: "나란히", desc: "대표 이미지와 글을 반반 나란히." },
] as const;
export type HomeLayout = (typeof HOME_LAYOUTS)[number]["key"];

export const HOME_BLOCK_TYPES = [
  // 메인 카드는 늘 하나만 있고 지울 수 없다 (더하기 목록에서 뺀다)
  { key: "main", name: "메인", desc: "대제목·문구·날짜 세기·대표 이미지" },
  { key: "text", name: "글", desc: "제목과 여러 줄 글" },
  { key: "image", name: "이미지", desc: "이미지 한 장 (설명 한 줄)" },
  { key: "imageText", name: "이미지 + 글", desc: "위쪽에 이미지, 아래에 제목과 글" },
  { key: "links", name: "링크 묶음", desc: "다른 사이트로 가는 버튼들" },
] as const;
export type HomeBlockType = (typeof HOME_BLOCK_TYPES)[number]["key"];

/**
 * 카드 그리드: 데스크톱 4칸, 한 줄 높이 HOME_ROW_PX.
 * x: 시작 칸(1~4), y: 시작 줄(1~), w: 차지하는 칸 수(1~4), h: 차지하는 줄 수(1~4).
 * 데스크톱은 x·y 자리에 그대로 놓는다(빈자리도 남는다). 휴대폰(2칸)은 위→아래, 왼쪽→오른쪽 순서대로 채운다.
 */
/** 데스크톱 칸 수 기본값과 고를 수 있는 범위 (Settings → Home 에서 정한다, HomeDesign.gridCols) */
export const HOME_GRID_COLS = 4;
export const HOME_GRID_COLS_MIN = 2;
export const HOME_GRID_COLS_MAX = 6;
export const HOME_GRID_ROWS_MAX = 4;
/** 그리드 줄 수 상한 (카드 16개 × 높이 4줄) */
export const HOME_GRID_Y_MAX = 64;
export const HOME_ROW_PX = 140;
export const HOME_GAP_PX = 16;

/** 카드 안 글의 가로 정렬 */
export const HOME_ALIGNS = [
  { key: "left", name: "왼쪽" },
  { key: "center", name: "가운데" },
  { key: "right", name: "오른쪽" },
] as const;
export type HomeAlign = (typeof HOME_ALIGNS)[number]["key"];
/** 카드 안 글의 세로 정렬 */
export const HOME_VALIGNS = [
  { key: "top", name: "위" },
  { key: "center", name: "가운데" },
  { key: "bottom", name: "아래" },
] as const;
export type HomeVAlign = (typeof HOME_VALIGNS)[number]["key"];

export type HomeLink = { label: string; url: string };
type Size = { w: number; h: number };
type Pos = { x: number; y: number };
type Align = { align: HomeAlign; valign: HomeVAlign };
/**
 * 카드 틀: 테두리·그림자를 카드마다 켜고 끈다.
 * 테두리를 켜면 테마 세부 편집의 카드·상자 테두리(색·두께)를, 정하지 않았으면 옅은 선 1px 을 쓴다.
 * 그림자를 켜면 테마의 카드 그림자를 쓴다.
 */
type Frame = { border: boolean; shadow: boolean };
/** 예전 모양 그대로: 테두리 없이 그림자만 */
export const DEFAULT_FRAME: Frame = { border: false, shadow: true };
export type HomeBlock = Size &
  Pos &
  Align &
  Frame &
  (
    | { id: string; type: "main" }
    | { id: string; type: "text"; title: string; body: string }
    | { id: string; type: "links"; title: string; links: HomeLink[] }
    /** imageV: 이미지를 올린 시각(주소 ?v= 로 캐시를 새로 받게). 아직 안 올렸으면 null */
    | { id: string; type: "image"; imageV: number | null; caption: string }
    | { id: string; type: "imageText"; imageV: number | null; title: string; body: string }
  );

export type HomeDesign = {
  layout: HomeLayout;
  /** 배경 이미지 흐림 (px, 0~24) */
  bgBlur: number;
  /** 배경 위에 바탕색을 덮는 정도 (%, 0~90). 높을수록 글이 또렷하다. */
  bgDim: number;
  /** 배경 이미지를 어디에 깔지 (BG_SCOPES) */
  bgScope: BgScope;
  /** 페이지별 설정일 때 페이지마다 고른 배경 (키: pageBgKey). 없는 페이지는 defaultPageBg 를 따른다. */
  bgPages: Record<string, PageBg>;
  /** 데스크톱 그리드 칸 수 (HOME_GRID_COLS_MIN~MAX). 휴대폰은 늘 2칸. */
  gridCols: number;
  blocks: HomeBlock[];
};

/** 배경 이미지 적용 범위 */
export const BG_SCOPES = [
  { key: "home", name: "메인에만", desc: "홈 화면에만 배경을 깝니다." },
  { key: "all", name: "페이지 전체", desc: "모든 페이지에 같은 배경을 깝니다." },
  { key: "pages", name: "페이지별 설정", desc: "페이지마다 배경을 끄거나 다른 이미지를 고릅니다." },
] as const;
export type BgScope = (typeof BG_SCOPES)[number]["key"];

/** 페이지별 배경: 없음 / 위의 배경 이미지 / 그 페이지에만 따로 올린 이미지 */
export const PAGE_BGS = [
  { key: "none", name: "없음" },
  { key: "common", name: "기본 배경" },
  { key: "own", name: "따로 올리기" },
] as const;
export type PageBg = (typeof PAGE_BGS)[number]["key"];

/**
 * 배경을 따로 고르는 페이지의 키: 홈(home), 게시판마다(s<게시판 id>), 그 밖의 페이지(other: 캐릭터·설정 등).
 * 따로 올린 이미지는 site_assets 의 page_bg_<키> 에 둔다.
 */
export const pageBgKey = { home: "home", other: "other", space: (id: number) => `s${id}` } as const;
export const PAGE_BG_KEY_RE = /^(home|other|s[1-9][0-9]{0,8})$/;
export const pageBgAssetKey = (page: string) => `page_bg_${page}`;
/** 페이지별 설정에서 아직 고르지 않은 페이지: 홈은 기본 배경, 나머지는 없음 (메인에만과 같은 모양에서 시작) */
export const defaultPageBg = (page: string): PageBg => (page === pageBgKey.home ? "common" : "none");
const PAGE_BG_MAX = 200;

export const HOME_BLOCKS_MAX = 16;
export const HOME_BLOCK_TITLE_MAX = 40;
export const HOME_BLOCK_BODY_MAX = 1000;
export const HOME_CAPTION_MAX = 80;
export const HOME_LINKS_MAX = 8;
export const HOME_LINK_LABEL_MAX = 30;

/** 카드 이미지의 site_assets 키 */
export const blockAssetKey = (id: string) => `home_block_${id}`;
export const BLOCK_ID_RE = /^[a-z0-9]{1,20}$/;

/** 새 카드의 기본 크기 */
export const DEFAULT_SIZE: Record<HomeBlockType, Size> = {
  main: { w: 4, h: 3 },
  text: { w: 2, h: 1 },
  image: { w: 1, h: 2 },
  imageText: { w: 2, h: 2 },
  links: { w: 2, h: 1 },
};

/** 정렬의 기본값: 예전 모양 그대로 (메인 카드는 세로 가운데, 나머지는 위) */
export const DEFAULT_ALIGN: Record<HomeBlockType, Align> = {
  main: { align: "left", valign: "center" },
  text: { align: "left", valign: "top" },
  image: { align: "left", valign: "bottom" },
  imageText: { align: "left", valign: "top" },
  links: { align: "left", valign: "top" },
};

export const MAIN_BLOCK: HomeBlock = { id: "main", type: "main", x: 1, y: 1, w: 4, h: 3, ...DEFAULT_ALIGN.main, ...DEFAULT_FRAME };
export const DEFAULT_HOME: HomeDesign = { layout: "card", bgBlur: 4, bgDim: 70, bgScope: "home", bgPages: {}, gridCols: HOME_GRID_COLS, blocks: [MAIN_BLOCK] };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").trim().slice(0, max) : "");
const multi = (v: unknown, max: number) =>
  typeof v === "string" ? v.normalize("NFC").replace(/\r\n?/g, "\n").trim().slice(0, max) : "";
const clamp = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
const version = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

/** http(s) 주소만 받는다 */
export function safeHomeUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function normalizePageBgs(raw: unknown): Record<string, PageBg> {
  const out: Record<string, PageBg> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw).slice(0, PAGE_BG_MAX)) {
    const bg = PAGE_BGS.find((x) => x.key === v)?.key;
    if (PAGE_BG_KEY_RE.test(k) && bg) out[k] = bg;
  }
  return out;
}

/**
 * 이 페이지에 깔 배경 이미지 주소 (없으면 null).
 * common: 기본 배경 주소, own: 페이지 키 → 따로 올린 이미지 주소
 */
export function resolvePageBg(design: HomeDesign, page: string, common: string | null, own: Record<string, string>): string | null {
  switch (design.bgScope) {
    case "home":
      return page === pageBgKey.home ? common : null;
    case "all":
      return common;
    case "pages": {
      const bg = design.bgPages[page] ?? defaultPageBg(page);
      return bg === "common" ? common : bg === "own" ? (own[page] ?? null) : null;
    }
  }
}

/** DB·폼에서 온 값을 검사하고 고친다. 알 수 없는 종류(예전의 공지·최근 로그 등)는 뺀다. */
export function normalizeHome(raw: unknown): HomeDesign {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const layout = HOME_LAYOUTS.find((l) => l.key === r.layout)?.key ?? DEFAULT_HOME.layout;
  const cols = clamp(r.gridCols, HOME_GRID_COLS_MIN, HOME_GRID_COLS_MAX, DEFAULT_HOME.gridCols);
  const seen = new Set<string>();
  const blocks: HomeBlock[] = [];
  for (const b of Array.isArray(r.blocks) ? r.blocks.slice(0, HOME_BLOCKS_MAX) : []) {
    if (!b || typeof b !== "object") continue;
    const x = b as Record<string, unknown>;
    const id = typeof x.id === "string" && BLOCK_ID_RE.test(x.id) && !seen.has(x.id) ? x.id : null;
    const type = HOME_BLOCK_TYPES.find((t) => t.key === x.type)?.key;
    if (!id || !type) continue;
    seen.add(id);
    const size = {
      w: clamp(x.w, 1, cols, Math.min(DEFAULT_SIZE[type].w, cols)),
      h: clamp(x.h, 1, HOME_GRID_ROWS_MAX, DEFAULT_SIZE[type].h),
      // 자리가 없으면(예전 설정) 0 으로 두고 아래 placeAll 이 빈자리에 놓는다
      x: clamp(x.x, 0, cols, 0),
      y: clamp(x.y, 0, HOME_GRID_Y_MAX, 0),
      align: HOME_ALIGNS.find((a) => a.key === x.align)?.key ?? DEFAULT_ALIGN[type].align,
      valign: HOME_VALIGNS.find((a) => a.key === x.valign)?.key ?? DEFAULT_ALIGN[type].valign,
      border: typeof x.border === "boolean" ? x.border : DEFAULT_FRAME.border,
      shadow: typeof x.shadow === "boolean" ? x.shadow : DEFAULT_FRAME.shadow,
    };
    switch (type) {
      case "main":
        if (!blocks.some((x) => x.type === "main")) blocks.push({ id, type, ...size });
        break;
      case "text":
        blocks.push({ id, type, ...size, title: str(x.title, HOME_BLOCK_TITLE_MAX), body: multi(x.body, HOME_BLOCK_BODY_MAX) });
        break;
      case "links": {
        const links = (Array.isArray(x.links) ? x.links : [])
          .slice(0, HOME_LINKS_MAX)
          .map((l) => {
            const o = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
            const url = safeHomeUrl(o.url);
            return url ? { label: str(o.label, HOME_LINK_LABEL_MAX) || new URL(url).hostname, url } : null;
          })
          .filter((l): l is HomeLink => l !== null);
        blocks.push({ id, type, ...size, title: str(x.title, HOME_BLOCK_TITLE_MAX), links });
        break;
      }
      case "image":
        blocks.push({ id, type, ...size, imageV: version(x.imageV), caption: str(x.caption, HOME_CAPTION_MAX) });
        break;
      case "imageText":
        blocks.push({
          id,
          type,
          ...size,
          imageV: version(x.imageV),
          title: str(x.title, HOME_BLOCK_TITLE_MAX),
          body: multi(x.body, HOME_BLOCK_BODY_MAX),
        });
        break;
    }
  }
  // 메인 카드가 없으면(예전 설정) 맨 앞에 넓게 넣는다
  if (!blocks.some((b) => b.type === "main")) blocks.unshift({ ...MAIN_BLOCK, id: seen.has("main") ? "mainx" : "main", x: 0, y: 0 });
  return {
    layout,
    bgBlur: clamp(r.bgBlur, 0, 24, DEFAULT_HOME.bgBlur),
    bgDim: clamp(r.bgDim, 0, 90, DEFAULT_HOME.bgDim),
    bgScope: BG_SCOPES.find((x) => x.key === r.bgScope)?.key ?? DEFAULT_HOME.bgScope,
    bgPages: normalizePageBgs(r.bgPages),
    gridCols: cols,
    blocks: placeAll(blocks, cols),
  };
}

/* ── 그리드 배치 ── */

type Rect = Pos & Size;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** 위→아래, 왼쪽→오른쪽 순서 (휴대폰 배치·탭 순서가 이 순서를 따른다) */
export const byPosition = <T extends Pos>(list: T[]) => [...list].sort((a, b) => a.y - b.y || a.x - b.x);
/** 폭에 맞게 시작 칸을 당긴다 */
const fitX = (x: number, w: number, cols: number) => Math.min(Math.max(1, x), cols - w + 1);
/** 카드 폭이 칸 수를 넘지 않게 */
const fitW = (w: number, cols: number) => Math.min(Math.max(1, w), cols);

/** placed 와 겹치지 않는 가장 위·왼쪽 빈자리 (w 는 cols 이하여야 한다) */
function firstFree(placed: Rect[], w: number, h: number, cols: number): Pos {
  for (let y = 1; ; y++) {
    for (let x = 1; x <= cols - w + 1; x++) {
      if (!placed.some((p) => overlaps(p, { x, y, w, h }))) return { x, y };
    }
  }
}

/** 자리가 맞는 카드는 그대로, 자리가 없거나 겹치는 카드는 빈자리에 놓는다 (불러올 때) */
export function placeAll<T extends HomeBlock>(list: T[], cols: number): T[] {
  const placed: T[] = [];
  const rest: T[] = [];
  for (const b of list) {
    const w = fitW(b.w, cols);
    const r = { ...b, w, x: b.x ? fitX(b.x, w, cols) : 0 };
    if (r.x && r.y && !placed.some((p) => overlaps(p, r))) placed.push(r);
    else rest.push(r);
  }
  for (const b of rest) placed.push({ ...b, ...firstFree(placed, b.w, b.h, cols) });
  return byPosition(placed);
}

/** 새 카드를 가장 위·왼쪽 빈자리에 더한다 */
export function addBlock(list: HomeBlock[], b: HomeBlock, cols: number): HomeBlock[] {
  const w = fitW(b.w, cols);
  return byPosition([...list, { ...b, w, ...firstFree(list, w, b.h, cols) }]);
}

/**
 * 칸 수를 바꾼다: 넓어지면 그대로 두고, 좁아지면 넘치는 카드의 폭을 줄이고 자리가 없는 카드는 빈자리로 옮긴다.
 * 위쪽 카드부터 자리를 잡으므로 대체로 위아래 순서가 유지된다.
 */
export function resizeGrid(list: HomeBlock[], cols: number): HomeBlock[] {
  return placeAll(byPosition(list), cols);
}

/**
 * 카드 하나를 자리·크기 r 로 옮긴다. 겹치는 카드는 그 아래로 밀어낸다(연쇄로).
 * 빈자리를 당겨 채우지는 않는다 — 놓은 자리 그대로 둔다.
 */
export function moveBlock(list: HomeBlock[], id: string, r: Partial<Rect>, cols: number): HomeBlock[] {
  const cur = list.find((b) => b.id === id);
  if (!cur) return list;
  const w = fitW(r.w ?? cur.w, cols);
  const moved = { ...cur, w, h: r.h ?? cur.h, x: fitX(r.x ?? cur.x, w, cols), y: Math.max(1, r.y ?? cur.y) } as HomeBlock;
  const placed: HomeBlock[] = [moved];
  for (const o of byPosition(list.filter((b) => b.id !== id))) {
    const b = { ...o };
    for (let hit = placed.find((p) => overlaps(p, b)); hit; hit = placed.find((p) => overlaps(p, b))) b.y = hit.y + hit.h;
    placed.push(b);
  }
  return byPosition(placed);
}
