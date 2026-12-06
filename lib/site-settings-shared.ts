/*
  배포용: 사이트 주인이 Settings 에서 바꾸는 값. 서버(lib/site-settings.ts)와 설정 화면이 같이 쓴다.
*/
import { DEFAULT_HOME, normalizeHome, type HomeDesign } from "./home-design";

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
  /** 카드·버튼 모서리 */
  corners: "round" | "square";
};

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
  theme: { paper: THEME_PRESETS[0].paper, ink: THEME_PRESETS[0].ink, point: null, corners: "round" },
  logoTint: true,
  home: DEFAULT_HOME,
  secretPosts: false,
  publicSite: false,
};


export const HEX_RE = /^#[0-9a-f]{6}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").trim().slice(0, max) : "");

/** DB·폼에서 온 값을 검사하고, 빈 값은 기본값으로 채운다. */
export function normalizeSettings(raw: unknown): SiteSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = (r.theme && typeof r.theme === "object" ? r.theme : {}) as Record<string, unknown>;
  const hex = (v: unknown, fallback: string) =>
    typeof v === "string" && HEX_RE.test(v.toLowerCase()) ? v.toLowerCase() : fallback;
  const since = typeof r.homeSince === "string" && DATE_RE.test(r.homeSince) ? r.homeSince : null;
  return {
    title: str(r.title, SITE_TITLE_MAX) || DEFAULT_SETTINGS.title,
    description: str(r.description, SITE_DESCRIPTION_MAX).replace(/\s+/g, " "),
    homeName: str(r.homeName, HOME_NAME_MAX) || DEFAULT_SETTINGS.homeName,
    homeText:
      (typeof r.homeText === "string" ? r.homeText.normalize("NFC").replace(/\r\n/g, "\n").trim().slice(0, HOME_TEXT_MAX) : "") ||
      DEFAULT_SETTINGS.homeText,
    homeSince: since,
    theme: {
      paper: hex(t.paper, DEFAULT_SETTINGS.theme.paper),
      ink: hex(t.ink, DEFAULT_SETTINGS.theme.ink),
      point: hex(t.point, "") || null,
      corners: t.corners === "square" ? "square" : "round",
    },
    logoTint: r.logoTint !== false,
    home: normalizeHome(r.home),
    secretPosts: r.secretPosts === true,
    publicSite: r.publicSite === true,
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
    "--theme-radius": t.corners === "round" ? "10px" : "0px",
    "--theme-radius-btn": t.corners === "round" ? "999px" : "0px",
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

export function themeCss(t: ThemeSettings) {
  const body = Object.entries(themeVars(t))
    .map(([k, v]) => `  ${k}: ${v};`)
    .join("\n");
  // html:root 는 app/theme.css 의 :root 보다 우선한다 (스타일시트 순서와 상관없이)
  return `html:root {\n${body}\n}\n`;
}
