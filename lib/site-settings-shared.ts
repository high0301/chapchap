/*
  배포용: 사이트 주인이 Settings 에서 바꾸는 값. 서버(lib/site-settings.ts)와 설정 화면이 같이 쓴다.
*/
import { DEFAULT_HOME, normalizeHome, type HomeDesign } from "./home-design";
import { normalizeStickers, type Sticker } from "./stickers";
import {
  componentCss,
  DEFAULT_LAYOUT,
  hexColor,
  layoutCss,
  normalizeComponents,
  normalizeLayout,
  type ThemeComponents,
  type ThemeLayout,
} from "./theme-components";

export type ThemeSettings = {
  /** 바탕색 */
  paper: string;
  /** 글자·선 색. 흐린 글자, 옅은 선, 옅은 면은 이 두 색을 섞어 만든다. */
  ink: string;
  /**
   * 포인트 색: 채운 버튼, 고른 탭·태그, 체크 상자, 형광펜에 쓴다. null 이면 글자색을 그대로 쓴다.
   * 그 위의 글자는 바탕색·글자색 중 더 잘 읽히는 쪽으로 정한다 (pointText).
   */
  point: string | null;
  /** 직접 정한 세부 색 (테마 파일에서 온다). 없는 색은 바탕·글자색을 섞어 만든다. */
  colors: Partial<Record<ThemeColorKey, string>>;
  /** 모서리 둥글기(px). card: 카드·상자·입력칸 / button: 버튼·태그 (RADIUS_PILL 이면 알약 모양) */
  radius: { card: number; button: number };
  font: ThemeFont;
  /** 컴포넌트마다 따로 정한 값 (Settings → 테마 세부 편집). 정하지 않은 값은 위의 기본 테마를 따른다. */
  components: ThemeComponents;
  /** 사이드바 위치 등 화면 배치 */
  layout: ThemeLayout;
};

/** 테마 파일에서 직접 정할 수 있는 세부 색 → CSS 변수 */
export const THEME_COLOR_VARS = {
  inkSoft: "--color-ink-soft",
  muted: "--color-muted",
  line: "--color-line",
  lineSoft: "--color-line-soft",
  wash: "--color-wash",
  danger: "--color-danger",
  highlight: "--color-highlight",
  onPoint: "--color-on-point",
} as const;
export type ThemeColorKey = keyof typeof THEME_COLOR_VARS;

/** 고를 수 있는 글꼴. 프리텐다드만 사이트에 들어 있고, 나머지는 기기에 깔린 글꼴을 쓴다. */
export const THEME_FONTS = [
  { key: "pretendard", label: "프리텐다드", css: `var(--font-pretendard), "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif` },
  { key: "system", label: "기기 기본 고딕", css: `system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif` },
  { key: "serif", label: "명조", css: `"Noto Serif KR", "Nanum Myeongjo", AppleMyungjo, Batang, serif` },
  // Settings 에서 올린 글꼴 (fontCss 의 @font-face). 안 올렸거나 없는 글자는 프리텐다드로 보인다.
  { key: "custom", label: "올린 글꼴", css: `"site-font", var(--font-pretendard), "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif` },
] as const;
export type ThemeFont = (typeof THEME_FONTS)[number]["key"];

export const RADIUS_CARD_MAX = 32;
export const RADIUS_BUTTON_MAX = 24;
/** 버튼 모서리를 이 값으로 두면 알약 모양 */
export const RADIUS_PILL = 999;

/**
 * 게시판 종류 (배포용, lib/spaces.ts 의 게시판마다 하나). 같은 종류의 게시판을 여러 개 만들 수 있다.
 * label: 이름을 비웠을 때 쓰는 기본 이름 / name: 설정 화면에서 보여 주는 종류 이름
 */
export const MENU_TARGETS = [
  { key: "profile", href: "/profile", label: "Profile", name: "프로필 (캐릭터 두 명을 나란히)" },
  { key: "log", href: "/log", label: "Log", name: "로그 (실시간 RP)" },
  { key: "gallery", href: "/gallery", label: "Gallery", name: "갤러리 (이미지)" },
  { key: "documents", href: "/documents", label: "Documents", name: "문서 (PDF)" },
  { key: "board", href: "/board", label: "Archive", name: "아카이브 (대화 백업)" },
  { key: "world", href: "/world", label: "World", name: "월드 (세계관 설정)" },
] as const;
export type MenuTarget = (typeof MENU_TARGETS)[number]["key"];
/** 게시판 이름 최대 길이 (spaces.label) */
export const MENU_LABEL_MAX = 20;

export const menuTarget = (key: MenuTarget) => MENU_TARGETS.find((t) => t.key === key)!;

export type SiteSettings = {
  title: string;
  /** 사이트 소개 한두 줄. 링크 미리보기(Open Graph)·검색 설명에 쓴다. 비우면 홈 문구를 쓴다. */
  description: string;
  /** 홈 가운데 상자의 대제목 줄 (예전 이름은 "이름"이라 키는 homeName 그대로 둔다) */
  homeName: string;
  /** 홈 가운데 상자의 문구 (줄바꿈으로 여러 줄) */
  homeText: string;
  /** 이 날을 1일째로 세어 홈에 보여 준다. 비우면 날짜 세기를 숨긴다. (YYYY-MM-DD) */
  homeSince: string | null;
  theme: ThemeSettings;
  /** 올린 로고를 글자색 한 가지로 칠할지(true), 원래 색 그대로 쓸지(false). 기본 로고는 늘 칠한다. */
  logoTint: boolean;
  /** 홈 화면 꾸미기 (레이아웃·배경·블록) */
  home: HomeDesign;
  /** 글쓰기/수정에서 비밀글을 고를 수 있는지. 꺼 두면 비밀글 칸이 숨고, 이미 비밀글인 글은 그대로 비밀로 남는다. */
  secretPosts: boolean;
  /**
   * 공개 사이트. 켜면 로그인이나 방문자 코드 없이도 누구나 방문자와 같은 권한(읽기, 열어 둔 메뉴만)으로 들어온다.
   * 끄면(기본) 회원 로그인이나 방문자 코드가 있어야만 들어온다.
   */
  publicSite: boolean;
  /** 화면 어디에든 붙이는 스티커 장식 (lib/stickers.ts) */
  stickers: Sticker[];
};

export const SITE_TITLE_MAX = 40;
export const SITE_DESCRIPTION_MAX = 160;
export const HOME_NAME_MAX = 40;
export const HOME_TEXT_MAX = 300;

/**
 * 테마 색 모음. 색은 Tailwind CSS 기본 팔레트(MIT)에서 골랐다.
 * 첫 번째가 기본값이다.
 */
export const THEME_PRESETS = [
  { key: "cream-navy", label: "크림 · 남색", paper: "#fbf8f2", ink: "#1e2a46" },
  { key: "white-ink", label: "흰색 · 먹색", paper: "#ffffff", ink: "#18181b" }, // zinc-900
  { key: "stone", label: "베이지 · 갈색", paper: "#fafaf9", ink: "#44403c" }, // stone-50 / stone-700
  { key: "teal", label: "민트 · 청록", paper: "#f0fdfa", ink: "#134e4a" }, // teal-50 / teal-900
  { key: "rose", label: "분홍 · 자주", paper: "#fff1f2", ink: "#4c0519" }, // rose-50 / rose-950
  { key: "violet", label: "연보라 · 보라", paper: "#f5f3ff", ink: "#2e1065" }, // violet-50 / violet-950
  { key: "night", label: "밤 (어두운 화면)", paper: "#18181b", ink: "#f4f4f5" }, // zinc-900 / zinc-100
] as const;

export const DEFAULT_SETTINGS: SiteSettings = {
  title: "사이트 제목",
  description: "",
  homeName: "대제목",
  homeText: "Settings 에서 이 문구를 바꿀 수 있습니다.",
  homeSince: null,
  theme: {
    paper: THEME_PRESETS[0].paper,
    ink: THEME_PRESETS[0].ink,
    point: null,
    colors: {},
    radius: { card: 10, button: RADIUS_PILL },
    font: "pretendard",
    components: {},
    layout: DEFAULT_LAYOUT,
  },
  logoTint: true,
  home: DEFAULT_HOME,
  secretPosts: false,
  publicSite: false,
  stickers: [],
};


export const HEX_RE = /^#[0-9a-f]{6}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").trim().slice(0, max) : "");
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;

const radius = (v: unknown, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(Math.max(Math.round(v), 0), max) : fallback;

/** 테마 값 검사. 예전 저장값(corners: "round" | "square")도 읽는다. */
function normalizeTheme(raw: unknown): ThemeSettings {
  const t = obj(raw);
  const d = DEFAULT_SETTINGS.theme;
  const colors: ThemeSettings["colors"] = {};
  for (const [k, v] of Object.entries(obj(t.colors))) {
    const c = hexColor(v);
    if (c && k in THEME_COLOR_VARS) colors[k as ThemeColorKey] = c;
  }
  const r = obj(t.radius);
  const square = t.corners === "square";
  const button = radius(r.button, RADIUS_PILL, square ? 0 : d.radius.button);
  return {
    paper: hexColor(t.paper) ?? d.paper,
    ink: hexColor(t.ink) ?? d.ink,
    point: hexColor(t.point),
    colors,
    radius: {
      card: radius(r.card, RADIUS_CARD_MAX, square ? 0 : d.radius.card),
      button: button > RADIUS_BUTTON_MAX ? RADIUS_PILL : button,
    },
    font: THEME_FONTS.find((f) => f.key === t.font)?.key ?? d.font,
    components: normalizeComponents(t.components),
    layout: normalizeLayout(t.layout),
  };
}

// ---------- 테마 파일 (JSON) ----------

const THEME_FILE_FORMAT = "hope-to-eternity-theme";

/**
 * 테마를 파일로 내보낼 모양. colors 에 바탕·글자·포인트 색과 직접 정한 세부 색을 같이 담는다.
 * 예: { "format": "hope-to-eternity-theme", "version": 1, "name": "밤바다",
 *       "colors": { "paper": "#101826", "ink": "#e8ecf4", "point": "#7dd3fc" },
 *       "radius": { "card": 14, "button": 999 }, "font": "pretendard",
 *       "components": { "buttonSolid": { "bg": "#7dd3fc", "radius": 6 } }, "layout": { "nav": "top" } }
 * components·layout 은 세부 편집에서 정한 것이 있을 때만 담는다.
 */
export function themeToFile(t: ThemeSettings, name: string) {
  return {
    format: THEME_FILE_FORMAT,
    version: 1,
    name,
    colors: { paper: t.paper, ink: t.ink, ...(t.point ? { point: t.point } : {}), ...t.colors },
    radius: t.radius,
    font: t.font,
    ...(Object.keys(t.components).length ? { components: t.components } : {}),
    ...(JSON.stringify(t.layout) !== JSON.stringify(DEFAULT_LAYOUT) ? { layout: t.layout } : {}),
  };
}

/** 테마 파일(JSON 글자)을 읽는다. 바탕·글자색은 꼭 있어야 하고, 모르는 항목은 무시한다. */
export function themeFromFile(text: string): { theme: ThemeSettings } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "JSON 형식이 아닙니다." };
  }
  const f = obj(raw);
  if (f.format !== undefined && f.format !== THEME_FILE_FORMAT) return { error: "이 사이트의 테마 파일이 아닙니다." };
  const { paper, ink, point, ...rest } = obj(f.colors);
  if (!hexColor(paper) || !hexColor(ink)) return { error: "colors 의 paper(바탕색)와 ink(글자색)를 #rrggbb 형식으로 적어 주세요." };
  const bad = Object.entries(rest).find(([k, v]) => !(k in THEME_COLOR_VARS) || !hexColor(v));
  if (bad) return { error: `colors.${bad[0]} 를 읽을 수 없습니다. (쓸 수 있는 색: ${Object.keys(THEME_COLOR_VARS).join(", ")})` };
  if (point !== undefined && point !== null && !hexColor(point)) return { error: "colors.point 를 #rrggbb 형식으로 적어 주세요." };
  if (f.font !== undefined && !THEME_FONTS.some((x) => x.key === f.font)) {
    return { error: `font 는 ${THEME_FONTS.map((x) => x.key).join(", ")} 중 하나여야 합니다.` };
  }
  return {
    theme: normalizeTheme({ paper, ink, point, colors: rest, radius: f.radius, font: f.font, components: f.components, layout: f.layout }),
  };
}

/** DB·폼에서 온 값을 검사하고, 빈 값은 기본값으로 채운다. */
export function normalizeSettings(raw: unknown): SiteSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const since = typeof r.homeSince === "string" && DATE_RE.test(r.homeSince) ? r.homeSince : null;
  return {
    title: str(r.title, SITE_TITLE_MAX) || DEFAULT_SETTINGS.title,
    description: str(r.description, SITE_DESCRIPTION_MAX).replace(/\s+/g, " "),
    homeName: str(r.homeName, HOME_NAME_MAX) || DEFAULT_SETTINGS.homeName,
    homeText:
      (typeof r.homeText === "string" ? r.homeText.normalize("NFC").replace(/\r\n/g, "\n").trim().slice(0, HOME_TEXT_MAX) : "") ||
      DEFAULT_SETTINGS.homeText,
    homeSince: since,
    theme: normalizeTheme(r.theme),
    logoTint: r.logoTint !== false,
    home: normalizeHome(r.home),
    secretPosts: r.secretPosts === true,
    publicSite: r.publicSite === true,
    stickers: normalizeStickers(r.stickers),
  };
}

/** 링크 미리보기에 쓸 설명: 정한 설명, 없으면 홈 문구(기본 문구는 빼고)를 한 줄로. */
export function siteDescription(s: SiteSettings) {
  if (s.description) return s.description;
  if (s.homeText === DEFAULT_SETTINGS.homeText) return undefined;
  return s.homeText.replace(/\s+/g, " ").slice(0, SITE_DESCRIPTION_MAX);
}

/** 상대 밝기 (WCAG) */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 두 색의 명암 대비 (1~21). 글자를 읽으려면 4.5 이상이 좋다. */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** 포인트 색 (안 정했으면 글자색) */
export const pointColor = (t: ThemeSettings) => t.point ?? t.ink;

/** 포인트 색 위에 얹는 글자색: 바탕색과 글자색 중 대비가 큰 쪽 */
export function pointText(t: ThemeSettings) {
  const p = pointColor(t);
  return contrast(p, t.paper) >= contrast(p, t.ink) ? t.paper : t.ink;
}

/** 테마를 CSS 변수로. 나머지 색은 바탕과 글자 색을 섞어서 만든다. */
export function themeVars(t: ThemeSettings): Record<string, string> {
  const dark = luminance(t.paper) < 0.2;
  const mix = (pct: number) => `color-mix(in oklab, ${t.ink} ${pct}%, ${t.paper})`;
  // 테마 파일에서 직접 정한 색은 섞어 만든 색 대신 쓴다. 키 목록은 늘 같다 (미리 보기에서 걷어 낼 때 쓴다).
  const own = Object.fromEntries(Object.entries(t.colors).map(([k, v]) => [THEME_COLOR_VARS[k as ThemeColorKey], v]));
  return {
    "color-scheme": dark ? "dark" : "light",
    "--color-paper": t.paper,
    "--color-ink": t.ink,
    "--color-ink-soft": mix(84),
    "--color-muted": mix(66),
    "--color-line": t.ink,
    "--color-line-soft": mix(14),
    "--color-wash": mix(6),
    "--color-danger": dark ? "#f87171" : "#b03a2e",
    "--color-point": pointColor(t),
    "--color-on-point": pointText(t),
    // 링크 색: 포인트 색을 정했으면 그 색, 아니면 파랑 (app/theme.css .link-tint)
    "--color-link": t.point ?? (dark ? "#60a5fa" : "#2563eb"),
    // 형광펜(선택된 글자 토글). 바탕색 쪽으로 섞어 어떤 테마에서도 글자가 읽히게 한다.
    // 포인트 색을 정했으면 그 색으로, 아니면 노랑으로 긋는다.
    "--color-highlight": t.point
      ? `color-mix(in oklab, ${t.point} ${dark ? 34 : 40}%, ${t.paper})`
      : `color-mix(in oklab, #facc15 ${dark ? 38 : 55}%, ${t.paper})`,
    ...own,
    "--theme-radius": `${t.radius.card}px`,
    "--theme-radius-btn": `${t.radius.button}px`,
    "--font-sans": THEME_FONTS.find((f) => f.key === t.font)!.css,
  };
}

/**
 * 사이드바 등의 로고(.site-logo). 칠하기면 그림을 마스크로 써서 글자색으로 칠하고, 아니면 그림을 그대로 보여 준다.
 * logoVersion 이 없으면 기본 로고(app/theme.css 의 .site-logo)를 그대로 둔다.
 */
export function logoCss(logoVersion: number | null, tint: boolean) {
  if (!logoVersion) return "";
  const url = `url(/site-logo?v=${logoVersion})`;
  return tint
    ? `.site-logo {
  background: currentColor;
  mask: ${url} center / contain no-repeat;
}
`
    : `.site-logo {
  background: ${url} center / contain no-repeat;
  mask: none;
}
`;
}

/** 올린 글꼴. 테마에서 "올린 글꼴"을 고르면 이 이름("site-font")을 쓴다. */
export function fontCss(fontVersion: number | null) {
  if (!fontVersion) return "";
  return `@font-face {
  font-family: "site-font";
  src: url(/site-font?v=${fontVersion});
  font-display: swap;
}
`;
}

export function themeCss(t: ThemeSettings) {
  const body = Object.entries(themeVars(t))
    .map(([k, v]) => `  ${k}: ${v};`)
    .join("\n");
  // html:root 는 app/theme.css 의 :root 보다 우선한다 (스타일시트 순서와 상관없이)
  return `html:root {\n${body}\n}\n` + componentCss(t.components, "html:root") + layoutCss(t.layout);
}
