/*
  배포용: 컴포넌트마다 따로 정하는 테마 (Settings → 테마 세부 편집, /settings/theme).
  정하지 않은 값은 기본 테마(바탕·글자·포인트 색, 모서리)를 그대로 따른다.
  화면이 어긋나지 않게 크기·여백·두께는 컴포넌트마다 정한 범위 안에서만 받는다.
  CSS 는 정한 값만 만든다 (componentCss). 정하지 않은 속성은 원래 화면의 클래스가 그대로 정한다.
*/

/** "#rrggbb" 또는 "#rgb" 를 "#rrggbb"(소문자)로. 아니면 null */
export function hexColor(v: unknown) {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) return "#" + [...s.slice(1)].map((c) => c + c).join("");
  return /^#[0-9a-f]{6}$/.test(s) ? s : null;
}

export const SHADOWS = ["none", "soft", "strong"] as const;
export type Shadow = (typeof SHADOWS)[number];
export const SHADOW_LABELS: Record<Shadow, string> = { none: "없음", soft: "옅게", strong: "진하게" };
export const WEIGHTS = [400, 500, 600, 700] as const;
/** 모서리를 이 값으로 두면 알약 모양 */
export const PILL = 999;

export type ComponentStyle = {
  bg?: string;
  fg?: string;
  border?: string;
  /** 고른 항목(지금 메뉴, 고른 탭)의 바탕·글자색 */
  activeBg?: string;
  activeFg?: string;
  borderWidth?: number;
  radius?: number;
  shadow?: Shadow;
  height?: number;
  padX?: number;
  weight?: number;
  /** 바탕 불투명도(%). 낮추면 뒤가 비친다 */
  opacity?: number;
  /** 뒤에 비치는 것을 흐리는 정도(px, backdrop-filter) */
  blur?: number;
  /** 폭(px). 사이드바만: 데스크톱에서 왼쪽·오른쪽에 세로로 둘 때 */
  width?: number;
};
export type ColorProp = "bg" | "fg" | "border" | "activeBg" | "activeFg";
export type NumberProp = "borderWidth" | "radius" | "height" | "padX" | "opacity" | "blur" | "width";

export const COLOR_PROP_LABELS: Record<ColorProp, string> = {
  bg: "바탕색",
  fg: "글자색",
  border: "테두리 색",
  activeBg: "고른 항목 바탕",
  activeFg: "고른 항목 글자",
};
export const NUMBER_PROP_LABELS: Record<NumberProp, string> = {
  borderWidth: "테두리 두께",
  radius: "모서리",
  height: "높이",
  padX: "좌우 여백",
  opacity: "바탕 불투명도",
  blur: "뒤 흐리기",
  width: "폭 (왼쪽·오른쪽에 세로로 둘 때)",
};
/** 숫자 속성의 단위 (없으면 px) */
export const NUMBER_PROP_UNITS: Partial<Record<NumberProp, string>> = { opacity: "%" };

type Range = readonly [min: number, max: number];
export type ComponentSpec = {
  key: string;
  label: string;
  hint: string;
  colors: readonly ColorProp[];
  /** 숫자 속성과 받을 수 있는 범위(px) */
  ranges: Partial<Record<NumberProp, Range>>;
  /** 모서리를 알약 모양으로 둘 수 있는지 */
  pill?: boolean;
  shadow?: boolean;
  weight?: boolean;
};

const BOX = ["bg", "fg", "border"] as const;
const BORDER: Range = [0, 3];
const RADIUS: Range = [0, 32];
const OPACITY: Range = [30, 100];
const BLUR: Range = [0, 24];

/** 편집할 수 있는 컴포넌트. 순서대로 편집 화면에 나온다. */
export const THEME_COMPONENTS = [
  {
    key: "buttonSolid",
    label: "채운 버튼",
    hint: "저장·확인 같은 주 동작",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: [0, 24], height: [28, 48], padX: [8, 32] },
    pill: true,
    shadow: true,
    weight: true,
  },
  {
    key: "buttonOutline",
    label: "기본 버튼",
    hint: "바탕이 옅은 보통 버튼",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: [0, 24], height: [28, 48], padX: [8, 32] },
    pill: true,
    shadow: true,
    weight: true,
  },
  {
    key: "buttonGhost",
    label: "글자 버튼",
    hint: "취소 같은 보조 동작",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: [0, 24], height: [28, 48], padX: [8, 32] },
    pill: true,
    weight: true,
  },
  {
    key: "card",
    label: "카드·상자",
    hint: "글 목록, 설정 상자 같은 내용 상자",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: RADIUS, opacity: OPACITY, blur: BLUR },
    shadow: true,
  },
  {
    key: "popup",
    label: "팝업·대화상자",
    hint: "떠 있는 메뉴, 확인 창",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: RADIUS, opacity: OPACITY, blur: BLUR },
    shadow: true,
  },
  {
    key: "input",
    label: "입력칸",
    hint: "글자를 적는 칸",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: RADIUS, height: [32, 48], padX: [8, 20] },
    shadow: true,
  },
  {
    key: "sidebar",
    label: "사이드바",
    hint: "메뉴가 담긴 떠 있는 상자",
    colors: ["bg", "border"],
    ranges: { width: [128, 320], borderWidth: BORDER, radius: RADIUS, opacity: OPACITY, blur: BLUR },
    shadow: true,
  },
  {
    key: "navItem",
    label: "사이드바 메뉴 항목",
    hint: "사이드바 안의 게시판 링크",
    colors: ["fg", "activeBg", "activeFg"],
    ranges: { radius: [0, 24], height: [28, 48], padX: [8, 24] },
    pill: true,
    weight: true,
  },
  {
    key: "seg",
    label: "탭 묶음",
    hint: "여러 개 중 하나를 고르는 버튼 묶음",
    colors: ["bg", "fg", "activeBg", "activeFg"],
    ranges: { radius: [0, 24] },
    pill: true,
    weight: true,
  },
  {
    key: "chip",
    label: "태그",
    hint: "글의 태그, 작은 알약",
    colors: BOX,
    ranges: { borderWidth: BORDER, radius: [0, 24], padX: [4, 16] },
    pill: true,
    weight: true,
  },
] as const satisfies readonly ComponentSpec[];

export type ThemeComponentKey = (typeof THEME_COMPONENTS)[number]["key"];
export type ThemeComponents = Partial<Record<ThemeComponentKey, ComponentStyle>>;

export const NAV_POSITIONS = [
  { key: "left", label: "왼쪽" },
  { key: "right", label: "오른쪽" },
  { key: "top", label: "위" },
  { key: "bottom", label: "아래" },
] as const;
export type NavPosition = (typeof NAV_POSITIONS)[number]["key"];
/** 사이드바 메뉴 모양. 아이콘은 Settings → 메뉴에서 게시판마다 올린다 (안 올린 게시판은 늘 글자로 보인다). */
export const MENU_STYLES = [
  { key: "text", label: "글자" },
  { key: "icon", label: "아이콘만" },
  { key: "iconLabel", label: "아이콘 + 올리면 이름표" },
  { key: "iconExpand", label: "아이콘 + 옆에 이름 펼치기" },
] as const;
export type MenuStyle = (typeof MENU_STYLES)[number]["key"];
export type ThemeLayout = {
  nav: NavPosition;
  menu: MenuStyle;
  /** 아이콘을 글자색 한 가지로 칠할지(true), 올린 그림 색 그대로 쓸지(false, 기본) */
  iconTint: boolean;
  /** 사이드바 맨 위 로고를 보일지 (.site-nav-logo) */
  navLogo: boolean;
  /** 홈 맨 위 로고·사이트 제목 줄을 보일지 (.home-brand) */
  homeBrand: boolean;
};
export const DEFAULT_LAYOUT: ThemeLayout = { nav: "left", menu: "text", iconTint: false, navLogo: true, homeBrand: true };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const clamp = (v: unknown, [min, max]: Range) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(Math.max(Math.round(v), min), max) : undefined;

/** 저장값·테마 파일에서 온 컴포넌트 값을 검사한다. 모르는 컴포넌트·속성은 버리고 범위 밖 숫자는 끝값으로 맞춘다. */
export function normalizeComponents(raw: unknown): ThemeComponents {
  const out: ThemeComponents = {};
  if (!isObj(raw)) return out;
  for (const spec of THEME_COMPONENTS as readonly ComponentSpec[]) {
    const r = raw[spec.key];
    if (!isObj(r)) continue;
    const s: ComponentStyle = {};
    for (const c of spec.colors) {
      const v = hexColor(r[c]);
      if (v) s[c] = v;
    }
    for (const [k, range] of Object.entries(spec.ranges) as [NumberProp, Range][]) {
      if (k === "radius" && spec.pill && typeof r.radius === "number" && r.radius > range[1]) s.radius = PILL;
      else {
        const v = clamp(r[k], range);
        if (v !== undefined) s[k] = v;
      }
    }
    if (spec.shadow && SHADOWS.includes(r.shadow as Shadow)) s.shadow = r.shadow as Shadow;
    if (spec.weight && WEIGHTS.includes(r.weight as (typeof WEIGHTS)[number])) s.weight = r.weight as number;
    if (Object.keys(s).length) out[spec.key as ThemeComponentKey] = s;
  }
  return out;
}

export function normalizeLayout(raw: unknown): ThemeLayout {
  const r = isObj(raw) ? raw : {};
  return {
    nav: NAV_POSITIONS.find((p) => p.key === r.nav)?.key ?? DEFAULT_LAYOUT.nav,
    menu: MENU_STYLES.find((m) => m.key === r.menu)?.key ?? DEFAULT_LAYOUT.menu,
    iconTint: r.iconTint === true,
    // 이 값이 없던 저장값·테마 파일은 보이는 것(기본)으로 본다
    navLogo: r.navLogo !== false,
    homeBrand: r.homeBrand !== false,
  };
}

// ---------- CSS ----------

/**
 * 컴포넌트마다 고를 CSS 선택자.
 * base: 컴포넌트 자체 / sized: 높이·여백을 바꿀 크기(작은 버튼·아이콘 버튼은 그대로 둔다)
 * idle·active: 고르지 않은 항목·고른 항목 (사이드바 메뉴, 탭)
 */
const SELECTORS: Record<ThemeComponentKey, { base: string; sized?: string; idle?: string; active?: string }> = {
  buttonSolid: {
    base: `.theme-btn-solid, [data-slot="button"][data-variant="default"]`,
    sized: `.theme-btn-solid:is(.theme-btn-md, .theme-btn-lg), [data-slot="button"][data-variant="default"][data-size="default"]`,
  },
  buttonOutline: {
    base: `.theme-btn-outline, [data-slot="button"][data-variant="outline"]`,
    sized: `.theme-btn-outline:is(.theme-btn-md, .theme-btn-lg), [data-slot="button"][data-variant="outline"][data-size="default"]`,
  },
  buttonGhost: {
    base: `.theme-btn-subtle, [data-slot="button"][data-variant="ghost"]`,
    sized: `.theme-btn-subtle:is(.theme-btn-md, .theme-btn-lg), [data-slot="button"][data-variant="ghost"][data-size="default"]`,
  },
  card: { base: `.box-soft` },
  popup: {
    base: `.box-pop, [data-slot="popover-content"], [data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="sheet-content"]`,
  },
  input: { base: `[data-slot="input"], [data-slot="textarea"], .field`, sized: `[data-slot="input"], input.field` },
  sidebar: { base: `.site-nav` },
  navItem: {
    base: `.site-nav-item`,
    sized: `.site-nav-item`,
    idle: `.site-nav-item:not([aria-current])`,
    active: `.site-nav-item[aria-current]`,
  },
  seg: {
    base: `.seg`,
    idle: `.seg > :not(.bg-ink.text-paper, [aria-current], [aria-pressed="true"])`,
    active: `.seg > :is(.bg-ink.text-paper, [aria-current], [aria-pressed="true"])`,
  },
  chip: { base: `.chip`, sized: `.chip` },
};

/** 올렸을 때 바탕이 바뀌는 컴포넌트 (상자·팝업·사이드바는 그대로 둔다) */
const INTERACTIVE = new Set<ThemeComponentKey>(["buttonSolid", "buttonOutline", "buttonGhost", "chip"]);

const shadowCss = (s: Shadow) =>
  s === "none"
    ? "none"
    : s === "soft"
      ? "0 1px 2px color-mix(in srgb, var(--color-ink) 5%, transparent), 0 4px 14px -4px color-mix(in srgb, var(--color-ink) 12%, transparent)"
      : "0 2px 6px color-mix(in srgb, var(--color-ink) 8%, transparent), 0 14px 32px -10px color-mix(in srgb, var(--color-ink) 32%, transparent)";

/**
 * 정한 값만 CSS 규칙으로 만든다. 이 규칙들은 레이어 밖이라 화면 파일의 Tailwind 클래스보다 우선한다.
 * scope: 사이트 전체는 "html:root", 편집 화면의 견본은 "html:root .theme-preview".
 * 사이트 전체 규칙은 견본(.theme-preview) 안에는 걸지 않는다. 견본에서 지운 값이 저장된 값으로 보이지 않게.
 */
export function componentCss(components: ThemeComponents, scope: string) {
  const inPreview = scope.includes(".theme-preview");
  const sel = (s: string, extra = "") => `${scope} :is(${s})${extra}${inPreview ? "" : ":not(.theme-preview *)"}`;
  const rules: string[] = [];
  const rule = (s: string, decls: unknown[], extra = "") => {
    const d = decls.filter((x): x is string => typeof x === "string" && x !== "");
    if (d.length) rules.push(`${sel(s, extra)} {\n${d.map((x) => `  ${x};`).join("\n")}\n}`);
  };
  for (const [key, st] of Object.entries(components) as [ThemeComponentKey, ComponentStyle][]) {
    const S = SELECTORS[key];
    if (!S) continue;
    // 사이드바 폭은 변수로 건다: (main)/layout.tsx 가 사이드바 폭과 본문 여백에 같이 쓴다 (위·아래 사이드바는 폭을 안 쓴다)
    if (key === "sidebar" && st.width !== undefined) rules.push(`${scope} {\n  --site-nav-w: ${st.width}px;\n}`);
    const box = [
      st.border && `border-color: ${st.border}`,
      st.borderWidth !== undefined && `border-width: ${st.borderWidth}px`,
      st.borderWidth !== undefined && `border-style: solid`,
      st.radius !== undefined && `border-radius: ${st.radius}px`,
      st.shadow && `box-shadow: ${shadowCss(st.shadow)}`,
    ];
    const text = [st.weight && `font-weight: ${st.weight}`];
    if (S.idle) {
      // 고르는 항목: 틀(base)엔 바탕·테두리를, 고르지 않은 항목엔 글자색을, 고른 항목엔 고른 색을 건다
      rule(S.base, [st.bg && `background-color: ${st.bg}`, ...(key === "seg" ? box : []), ...text]);
      if (key === "seg") rule(`${S.base} > *`, [st.radius !== undefined && `border-radius: ${Math.max(st.radius - 3, 0)}px`]);
      else rule(S.base, [st.radius !== undefined && `border-radius: ${st.radius}px`]);
      rule(S.idle, [st.fg && `color: ${st.fg}`]);
      rule(S.active!, [st.activeBg && `background-color: ${st.activeBg}`, st.activeFg && `color: ${st.activeFg}`]);
    } else {
      // 불투명도를 정하면 바탕색(안 정했으면 테마 바탕색)을 그만큼만 칠해 뒤가 비치게 한다
      const bg =
        st.opacity !== undefined ? `color-mix(in srgb, ${st.bg ?? "var(--color-paper)"} ${st.opacity}%, transparent)` : st.bg;
      rule(S.base, [
        bg && `background-color: ${bg}`,
        st.fg && `color: ${st.fg}`,
        ...box,
        ...text,
        st.blur !== undefined && `backdrop-filter: blur(${st.blur}px)`,
        st.blur !== undefined && `-webkit-backdrop-filter: blur(${st.blur}px)`,
      ]);
      // 누르는 것(버튼·태그)은 바탕을 정했으면 올렸을 때 그 색을 살짝 바꾼다 (원래 화면의 hover 바탕보다 우선)
      if (INTERACTIVE.has(key)) {
        if (st.bg) rule(S.base, [`background-color: color-mix(in oklab, ${st.bg} 88%, var(--color-ink))`, st.fg && `color: ${st.fg}`], ":hover:not(:disabled)");
        else if (st.fg) rule(S.base, [`color: ${st.fg}`], ":hover:not(:disabled)");
      }
    }
    if (S.sized) {
      rule(S.sized, [
        st.height !== undefined && `height: ${st.height}px`,
        st.height !== undefined && `min-height: ${st.height}px`,
        // 메뉴 항목은 위아래 여백으로 높이를 잡던 링크라, 높이를 정하면 글자를 가운데로
        key === "navItem" && st.height !== undefined && `display: flex; align-items: center; padding-block: 0`,
        st.padX !== undefined && `padding-inline: ${st.padX}px`,
      ]);
    }
  }
  return rules.length ? rules.join("\n") + "\n" : "";
}

/**
 * 사이드바 위치 (데스크톱만, 모바일은 늘 위쪽 가로 줄). 왼쪽은 app/(main)/layout.tsx 의 기본 모양이라 규칙이 없다.
 * 왼쪽 아래 부가 메뉴 버튼(.site-submenu)과 오른쪽 아래 할 일 버튼(.site-fab)이 사이드바와 겹치지 않게 같이 옮긴다.
 */
export function layoutCss(layout: ThemeLayout) {
  const horizontal = `
  html:root .site-nav {
    flex-direction: row;
    align-items: center;
    width: auto;
    height: 3.5rem;
    max-height: none;
    gap: 1.25rem;
    padding: 0 1rem;
  }
  html:root .site-nav-scroll {
    overflow-x: auto;
    overflow-y: hidden;
    margin-block: -0.5rem;
    padding-block: 0.5rem;
  }
  html:root .site-nav-list {
    flex-direction: row;
    align-items: center;
  }
  html:root .site-body {
    padding-left: 0;
  }`;
  const rules: Record<NavPosition, string> = {
    left: "",
    right: `
  html:root .site-nav {
    left: auto;
    right: 1rem;
  }
  html:root .site-body {
    padding-left: 0;
    padding-right: calc(var(--site-nav-w, 11rem) + 2rem);
  }
  html:root .site-submenu {
    left: auto;
    right: 1rem;
  }
  html:root .site-fab {
    right: auto;
    left: 1rem;
  }`,
    top: `${horizontal}
  html:root .site-nav {
    top: 1rem;
    left: 1rem;
    right: 1rem;
  }
  html:root .site-body {
    padding-top: 5.5rem;
  }`,
    bottom: `${horizontal}
  html:root .site-nav {
    top: auto;
    bottom: 1rem;
    left: 5rem;
    right: 5rem;
  }
  html:root .site-body {
    padding-bottom: 5.5rem;
  }`,
  };
  // 편집 화면의 견본 사이드바(.theme-preview 안)는 옮기지 않는다
  let body = rules[layout.nav].replace(/(html:root \.[\w-]+) \{/g, "$1:not(.theme-preview *) {");
  // 아이콘 메뉴면 세로 사이드바를 아이콘 폭으로 좁히고 본문 여백도 줄인다.
  // 아이콘 없는 메뉴(글자로 보임)가 하나라도 있으면 원래 폭을 둔다 (좁히면 글자가 본문을 덮는다).
  // 옆에 이름 펼치기는 이름이 메뉴칸 안에 들어가야 하므로 좁히지 않는다.
  if ((layout.menu === "icon" || layout.menu === "iconLabel") && (layout.nav === "left" || layout.nav === "right")) {
    const allIcons = `html:root:not(:has(.site-nav .site-nav-item:not(.has-icon)))`;
    body += `
  ${allIcons} .site-nav:not(.theme-preview *) {
    width: auto;
  }
  ${allIcons} .site-body {
    padding-${layout.nav}: 6.5rem;
  }`;
  }
  return (body ? `@media (width >= 48rem) {${body}\n}\n` : "") + menuCss(layout, "html:root") + brandCss(layout, "html:root");
}

/**
 * 로고·사이트 제목 감추기: 사이드바 맨 위 로고(.site-nav-logo), 홈 맨 위 로고·사이트 제목 줄(.home-brand).
 * scope: 사이트 전체는 "html:root", 편집 화면의 견본은 "html:root .theme-preview".
 */
export function brandCss(layout: ThemeLayout, scope: string) {
  const inPreview = scope.includes(".theme-preview");
  const sel = (s: string) => `${scope} ${s}${inPreview ? "" : ":not(.theme-preview *)"}`;
  const hidden = [!layout.navLogo && sel(".site-nav-logo"), !layout.homeBrand && sel(".home-brand")].filter(Boolean);
  return hidden.length ? `${hidden.join(",\n")} {\n  display: none;\n}\n` : "";
}

/**
 * 메뉴 모양: 아이콘을 올린 메뉴 항목(.has-icon)만 아이콘으로 바꾸고, 이름은 화면 읽기 프로그램용으로 남긴다.
 * iconLabel 은 데스크톱에서 아이콘에 마우스를 올리거나 키보드로 옮기면 이름표를 사이드바 바깥쪽 옆에 띄운다.
 * iconExpand 는 올렸을 때·지금 메뉴일 때 메뉴칸 안에서 아이콘 옆에 이름을 펼친다 (모바일도 지금 메뉴는 이름이 보인다).
 * scope: 사이트 전체는 "html:root", 편집 화면의 견본은 "html:root .theme-preview" (견본은 늘 왼쪽 사이드바).
 */
export function menuCss(layout: ThemeLayout, scope: string) {
  const inPreview = scope.includes(".theme-preview");
  const sel = (s: string) => `${scope} ${s}${inPreview ? "" : ":not(.theme-preview *)"}`;
  let css = "";
  // 기본(app/theme.css)은 그림 그대로. 칠하기면 그림을 마스크로 써서 글자색으로 칠한다.
  // 견본은 사이트에 저장된 값과 상관없이 늘 지금 고른 쪽을 건다.
  if (layout.iconTint) {
    css += `${sel(".site-nav-icon")} {\n  background: currentColor;\n  mask: var(--nav-icon) center / contain no-repeat;\n}\n`;
  } else if (inPreview) {
    css += `${sel(".site-nav-icon")} {\n  background: var(--nav-icon) center / contain no-repeat;\n  mask: none;\n}\n`;
  }
  if (layout.menu === "text") return css;
  css += `${sel(".site-nav-item.has-icon")} {
  display: flex;
  align-items: center;
  position: relative;
}
${sel(".site-nav-item.has-icon .site-nav-icon")} {
  display: block;
}
`;
  if (layout.menu === "iconExpand") {
    // 메뉴칸 안에서 아이콘 옆에 이름이 펼쳐진다: 올렸을 때·키보드로 옮겼을 때·지금 메뉴일 때
    css += `${sel(".site-nav-item.has-icon .site-nav-label")} {
  display: inline-block;
  max-width: 0;
  margin-inline-start: 0;
  overflow: hidden;
  white-space: nowrap;
  opacity: 0;
  transition: max-width 0.28s ease, margin 0.28s ease, opacity 0.2s ease;
}
${sel(".site-nav-item.has-icon:is(:hover, :focus-visible, [aria-current]) .site-nav-label")} {
  max-width: 10rem;
  margin-inline-start: 0.5rem;
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  ${sel(".site-nav-item.has-icon .site-nav-label")} {
    transition: none;
  }
}
`;
    return css;
  }
  // 아이콘만 / 아이콘 + 올리면 이름: 이름은 화면 읽기 프로그램용으로만 남긴다
  css += `${sel(".site-nav-item.has-icon .site-nav-label")} {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
`;
  if (layout.menu === "iconLabel") {
    // 이름표는 사이드바 테두리 밖으로 넉넉히 띄운다 (항목 끝 → 사이드바 안쪽 여백 0.75rem·테두리 → 그 밖으로 0.75rem).
    // from: 숨어 있을 때 사이드바 쪽으로 조금 당겨 둔 자리, to: 보일 때 자리 (그 사이를 미끄러지듯 움직인다)
    const nav = inPreview ? "left" : layout.nav;
    const place = {
      left: { pos: "left: calc(100% + 1.5rem + 1px); top: 50%;", from: "-0.5rem -50%", to: "0 -50%" },
      right: { pos: "right: calc(100% + 1.5rem + 1px); top: 50%;", from: "0.5rem -50%", to: "0 -50%" },
      top: { pos: "top: calc(100% + 1.25rem + 1px); left: 50%;", from: "-50% -0.5rem", to: "-50% 0" },
      bottom: { pos: "bottom: calc(100% + 1.25rem + 1px); left: 50%;", from: "-50% 0.5rem", to: "-50% 0" },
    }[nav];
    // 메뉴 줄의 스크롤 영역이 이름표를 자르지 않게 데스크톱에선 넘쳐 보이게 둔다
    css += `@media (width >= 48rem) and (hover: hover) {
  ${sel(".site-nav-scroll")} {
    overflow: visible;
  }
  ${sel(".site-nav-item.has-icon .site-nav-label")} {
    width: auto;
    height: auto;
    overflow: visible;
    clip-path: none;
    z-index: 50;
    pointer-events: none;
    padding: 0.35rem 0.7rem;
    border-radius: var(--radius-md);
    background: var(--color-ink);
    color: var(--color-paper);
    font-size: 0.75rem;
    font-weight: 500;
    box-shadow: 0 4px 14px -4px color-mix(in srgb, var(--color-ink) 35%, transparent);
    ${place.pos}
    translate: ${place.from};
    opacity: 0;
    transition: opacity 0.18s ease, translate 0.22s ease;
  }
  ${sel(".site-nav-item.has-icon:is(:hover, :focus-visible) .site-nav-label")} {
    translate: ${place.to};
    opacity: 1;
  }
}
@media (width >= 48rem) and (hover: hover) and (prefers-reduced-motion: reduce) {
  ${sel(".site-nav-item.has-icon .site-nav-label")} {
    transition: none;
  }
}
`;
  }
  return css;
}
