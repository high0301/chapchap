"use client";

import { useState, useTransition, type CSSProperties } from "react";
import { Button } from "@/app/components/button";
import { Input } from "@/components/ui/input";
import { cx } from "@/lib/cx";
import { pointColor, type ThemeSettings } from "@/lib/site-settings-shared";
import {
  COLOR_PROP_LABELS,
  componentCss,
  menuCss,
  brandCss,
  MENU_STYLES,
  NUMBER_PROP_UNITS,
  DEFAULT_LAYOUT,
  NAV_POSITIONS,
  NUMBER_PROP_LABELS,
  PILL,
  SHADOW_LABELS,
  SHADOWS,
  THEME_COMPONENTS,
  WEIGHTS,
  type ColorProp,
  type ComponentSpec,
  type ComponentStyle,
  type NavPosition,
  type NumberProp,
  type ThemeComponentKey,
  type ThemeComponents,
  type ThemeLayout,
} from "@/lib/theme-components";
import { saveThemeDetail } from "../site-actions";

const SPECS = THEME_COMPONENTS as readonly ComponentSpec[];
const PREVIEW_SCOPE = "html:root .theme-preview";
/** 견본 메뉴에 쓰는 아이콘 (동그라미·네모·세모) */
const SAMPLE_ICONS = [
  `<circle cx="12" cy="12" r="8"/>`,
  `<rect x="4" y="4" width="16" height="16" rx="3"/>`,
  `<path d="M12 3 21 20H3z"/>`,
].map((d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#2563eb">${d}</svg>`)}")`);
const WEIGHT_LABELS: Record<number, string> = { 400: "보통", 500: "중간", 600: "굵게", 700: "아주 굵게" };

/**
 * 저장한 테마(/site-theme.css)를 다시 받아 지금 화면(사이드바 등)에도 바로 보이게 한다.
 * 페이지는 처음 받은 스타일시트를 계속 쓰므로, 새 주소로 받은 뒤 옛 것을 걷어 낸다 (그 사이 깜빡이지 않게).
 */
function reloadThemeCss() {
  const old = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href^="/site-theme.css"]');
  if (!old) return;
  const next = old.cloneNode() as HTMLLinkElement;
  next.href = `/site-theme.css?t=${Date.now()}`;
  next.onload = () => old.remove();
  old.after(next);
}

/** 견본 뒤에 깔 배경 (Settings → Home 의 배경 이미지) */
export type PreviewBackdrop = { url: string; blur: number; dim: number };

export function ThemeEditor({ initial, backdrop }: { initial: ThemeSettings; backdrop: PreviewBackdrop | null }) {
  const [components, setComponents] = useState<ThemeComponents>(initial.components);
  const [layout, setLayout] = useState<ThemeLayout>(initial.layout);
  const [saved, setSaved] = useState(() => JSON.stringify([initial.components, initial.layout]));
  const [selected, setSelected] = useState<ThemeComponentKey>("buttonSolid");
  const [message, setMessage] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  /** 견본 뒤에 배경을 깔지 (저장하지 않는 보기 설정) */
  const [showBackdrop, setShowBackdrop] = useState(!!backdrop);
  const dirty = JSON.stringify([components, layout]) !== saved;

  const spec = SPECS.find((s) => s.key === selected)!;
  const style: ComponentStyle = components[selected] ?? {};
  /** 고른 컴포넌트의 값 하나를 바꾼다. undefined 면 지워서 기본 테마를 따르게 한다. */
  const set = <K extends keyof ComponentStyle>(k: K, v: ComponentStyle[K] | undefined) => {
    setMessage(null);
    setComponents((all) => {
      const next = { ...all[selected], [k]: v };
      if (v === undefined) delete next[k];
      const out = { ...all, [selected]: next };
      if (!Object.keys(next).length) delete out[selected];
      return out;
    });
  };
  // 색을 아직 안 정했을 때 색 고르기 칸에 먼저 보여 줄 색 (지금 기본 테마의 색)
  const fallbackColor: Record<ColorProp, string> = {
    bg: initial.paper,
    fg: initial.ink,
    border: initial.ink,
    activeBg: pointColor(initial),
    activeFg: initial.paper,
  };

  const save = () =>
    start(async () => {
      const r = await saveThemeDetail(components, layout);
      if (r.error) return setMessage({ text: r.error });
      setSaved(JSON.stringify([components, layout]));
      reloadThemeCss();
      setMessage({ ok: true, text: "저장했습니다." });
    });

  return (
    <div className="grid max-w-6xl gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* 고르는 쪽 */}
      <div className="min-w-0 space-y-10">
        <section>
          <h2 className="text-sm font-medium">컴포넌트</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {SPECS.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={selected === s.key}
                onClick={() => setSelected(s.key as ThemeComponentKey)}
                className={cx(
                  "flex items-center gap-1.5 rounded-[var(--theme-radius-btn)] px-3 py-1.5 text-xs transition-colors",
                  selected === s.key ? "bg-ink text-paper" : "bg-wash text-muted hover:text-ink",
                )}
              >
                {s.label}
                {components[s.key as ThemeComponentKey] && <span aria-label="바꾼 값 있음" className="size-1.5 rounded-full bg-current" />}
              </button>
            ))}
          </div>
        </section>

        <section className="box-soft p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-medium">{spec.label}</h2>
            <button
              type="button"
              onClick={() => {
                setMessage(null);
                setComponents((all) => {
                  const rest = { ...all };
                  delete rest[selected];
                  return rest;
                });
              }}
              disabled={!components[selected]}
              className="text-xs text-muted hover:text-ink disabled:opacity-40"
            >
              이 컴포넌트 기본으로
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">{spec.hint}</p>

          <div className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {spec.colors.map((c) => (
              <ColorField
                key={c}
                label={COLOR_PROP_LABELS[c]}
                value={style[c]}
                fallback={fallbackColor[c]}
                onChange={(v) => set(c, v)}
              />
            ))}
          </div>

          <div className="mt-6 space-y-4">
            {(Object.entries(spec.ranges) as [NumberProp, readonly [number, number]][]).map(([k, range]) => (
              <RangeField
                key={k}
                label={NUMBER_PROP_LABELS[k]}
                range={range}
                value={style[k]}
                pill={k === "radius" && spec.pill}
                unit={NUMBER_PROP_UNITS[k] ?? "px"}
                onChange={(v) => set(k, v)}
              />
            ))}
          </div>

          {spec.shadow && (
            <Choice
              label="그림자"
              options={SHADOWS.map((s) => ({ value: s, label: SHADOW_LABELS[s] }))}
              value={style.shadow}
              onChange={(v) => set("shadow", v)}
            />
          )}
          {spec.weight && (
            <Choice
              label="글자 굵기"
              options={WEIGHTS.map((w) => ({ value: w, label: WEIGHT_LABELS[w] }))}
              value={style.weight}
              onChange={(v) => set("weight", v)}
            />
          )}
        </section>

        <section>
          <h2 className="text-sm font-medium">사이드바 위치</h2>
          <p className="mt-1 text-xs text-muted">데스크톱 화면에서의 위치입니다. 모바일은 늘 위쪽 가로 줄입니다. 저장하면 바로 바뀝니다.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {NAV_POSITIONS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={layout.nav === p.key}
                onClick={() => {
                  setMessage(null);
                  setLayout((l) => ({ ...l, nav: p.key }));
                }}
                className={cx(
                  "flex flex-col items-center gap-2 rounded-lg p-2 text-xs transition-colors",
                  layout.nav === p.key ? "bg-wash text-ink ring-2 ring-ink" : "text-muted hover:bg-wash",
                )}
              >
                <LayoutSketch nav={p.key} />
                {p.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium">메뉴 모양</h2>
          <p className="mt-1 text-xs text-muted">
            아이콘은 Settings → Menu 에서 게시판마다 올립니다. 아이콘이 없는 메뉴는 늘 글자로 보입니다. 이름표는 마우스를 쓰는
            데스크톱에서만 뜹니다. 옆에 이름 펼치기는 올렸을 때와 지금 보고 있는 메뉴에서 이름이 보입니다.
          </p>
          <div className="seg mt-3 flex w-fit flex-wrap text-xs">
            {MENU_STYLES.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={layout.menu === m.key}
                onClick={() => {
                  setMessage(null);
                  setLayout((l) => ({ ...l, menu: m.key }));
                }}
                className={cx("px-3 py-1.5 transition-colors", layout.menu === m.key ? "bg-ink text-paper" : "text-muted hover:text-ink")}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs">아이콘 색</p>
          <div className="seg mt-2 flex w-fit flex-wrap text-xs">
            {[
              { tint: false, label: "올린 그림 그대로" },
              { tint: true, label: "한 가지 색으로 칠하기" },
            ].map((o) => (
              <button
                key={String(o.tint)}
                type="button"
                aria-pressed={layout.iconTint === o.tint}
                onClick={() => {
                  setMessage(null);
                  setLayout((l) => ({ ...l, iconTint: o.tint }));
                }}
                className={cx("px-3 py-1.5 transition-colors", layout.iconTint === o.tint ? "bg-ink text-paper" : "text-muted hover:text-ink")}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted">
            칠하기는 메뉴 글자색을 따릅니다. 색은 위의 사이드바 메뉴 항목에서 글자색·고른 항목 글자로 바꿉니다.
          </p>
        </section>

        <section>
          <h2 className="text-sm font-medium">로고·사이트 제목</h2>
          <p className="mt-1 text-xs text-muted">끄면 그 자리를 비우고 감춥니다. 로고 그림과 사이트 제목은 Settings 에서 바꿉니다.</p>
          <div className="mt-3 flex flex-col gap-2 text-xs">
            {[
              { key: "navLogo" as const, label: "사이드바 맨 위 로고" },
              { key: "homeBrand" as const, label: "홈 맨 위 로고·사이트 제목" },
            ].map((o) => (
              <label key={o.key} className="flex w-fit items-center gap-2">
                <input
                  type="checkbox"
                  checked={layout[o.key]}
                  onChange={(e) => {
                    setMessage(null);
                    setLayout((l) => ({ ...l, [o.key]: e.target.checked }));
                  }}
                  className="accent-ink size-3.5"
                />
                {o.label}
              </label>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="solid" size="md" onClick={save} disabled={pending || !dirty}>
            {pending ? "저장 중…" : "저장"}
          </Button>
          <Button
            variant="subtle"
            size="md"
            onClick={() => {
              setMessage(null);
              setComponents({});
              setLayout(DEFAULT_LAYOUT);
            }}
            disabled={pending || (!Object.keys(components).length && JSON.stringify(layout) === JSON.stringify(DEFAULT_LAYOUT))}
          >
            모두 기본으로
          </Button>
          {message ? (
            <p role="status" className={cx("text-xs", message.ok ? "text-muted" : "text-danger")}>
              {message.text}
            </p>
          ) : (
            dirty && <p className="text-xs text-muted">저장하지 않은 바뀐 값이 있습니다.</p>
          )}
        </div>
      </div>

      {/* 견본: 고치는 대로 바로 보인다. 저장 전엔 이 안에만 걸린다. */}
      <div className="min-w-0 xl:sticky xl:top-0 xl:self-start">
        {/* 사이트에 저장된 사이드바 폭(--site-nav-w)이 견본으로 넘어오지 않게 먼저 지운다. 정했으면 componentCss 가 다시 건다. */}
        <style>{`${PREVIEW_SCOPE} { --site-nav-w: initial; }\n` + componentCss(components, PREVIEW_SCOPE) + menuCss(layout, PREVIEW_SCOPE) + brandCss(layout, PREVIEW_SCOPE)}</style>
        <div className="mb-3 flex items-center justify-between gap-3">
          <label className={cx("flex items-center gap-2 text-xs", backdrop ? "text-muted" : "text-muted/60")}>
            <input
              type="checkbox"
              checked={showBackdrop && !!backdrop}
              disabled={!backdrop}
              onChange={(e) => setShowBackdrop(e.target.checked)}
              className="accent-ink size-4"
            />
            견본 뒤에 배경 깔기
          </label>
          {!backdrop && <span className="text-[11px] text-muted">Settings → Home 에서 배경 이미지를 올리면 쓸 수 있습니다.</span>}
        </div>
        <Preview selected={selected} onSelect={setSelected} backdrop={showBackdrop ? backdrop : null} />
        <p className="mt-3 text-xs text-muted">견본을 누르면 그 컴포넌트를 고릅니다.</p>
      </div>
    </div>
  );
}

/** 견본 모음. 실제 화면과 같은 클래스를 써서 사이트에 걸릴 모양 그대로 보인다. */
function Preview({
  selected,
  onSelect,
  backdrop,
}: {
  selected: ThemeComponentKey;
  onSelect: (k: ThemeComponentKey) => void;
  backdrop: PreviewBackdrop | null;
}) {
  const slot = { selected, onSelect };
  return (
    <div
      className={cx("theme-preview relative isolate overflow-hidden rounded-xl p-5", !backdrop && "bg-wash/60")}
      aria-label="견본"
      role="group"
    >
      {backdrop && (
        // 사이트 배경(PageBackground)과 같은 방식: 흐리게 깔고 바탕색을 덮는다
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center"
            style={{ backgroundImage: `url(${backdrop.url})`, filter: `blur(${backdrop.blur}px)` }}
          />
          <div className="absolute inset-0 bg-paper" style={{ opacity: backdrop.dim / 100 }} />
        </div>
      )}
      <div className="flex flex-wrap gap-5">
        <Slot {...slot} k="sidebar" className="shrink-0">
          <div className="site-nav flex w-[var(--site-nav-w,9rem)] flex-col gap-3 rounded-xl border border-border bg-background/85 p-3 shadow-lg">
            <span aria-hidden className="site-nav-logo site-logo mx-auto size-7 text-ink" />
            <Slot {...slot} k="navItem" className="-m-1.5">
              <nav className="flex flex-col gap-1">
                {["Log", "Gallery", "World"].map((label, i) => (
                  <a
                    key={label}
                    href="#"
                    aria-current={i === 0 ? "page" : undefined}
                    className={cx(
                      "site-nav-item has-icon rounded-lg px-3.5 py-2.5 text-sm font-medium",
                      i === 0 ? "bg-primary text-primary-foreground" : "text-muted hover:bg-secondary hover:text-ink",
                    )}
                  >
                    <span aria-hidden className="site-nav-icon" style={{ "--nav-icon": SAMPLE_ICONS[i] } as CSSProperties} />
                    <span className="site-nav-label">{label}</span>
                  </a>
                ))}
              </nav>
            </Slot>
          </div>
        </Slot>

        <div className="min-w-52 flex-1 space-y-4">
          <Slot {...slot} k="seg">
            <div className="seg flex w-fit text-xs whitespace-nowrap">
              <button type="button" className="bg-ink text-paper px-3 py-1.5">
                전체
              </button>
              <button type="button" className="px-3 py-1.5 text-muted hover:text-ink">
                일상
              </button>
              <button type="button" className="px-3 py-1.5 text-muted hover:text-ink">
                설정
              </button>
            </div>
          </Slot>
          <Slot {...slot} k="card">
            <div className="box-soft p-4">
              <p className="text-sm font-medium">카드 제목</p>
              <p className="mt-1 text-xs text-muted">글 목록이나 설정 상자가 이런 모양입니다.</p>
              <Slot {...slot} k="chip" className="-mx-1.5 mt-1.5 flex w-fit flex-wrap gap-1.5">
                <span className="chip px-2.5 py-0.5 text-xs">#태그</span>
                <span className="chip px-2.5 py-0.5 text-xs">#일상</span>
              </Slot>
            </div>
          </Slot>
          <Slot {...slot} k="input">
            <Input placeholder="입력칸" readOnly />
          </Slot>
          <div className="flex flex-wrap gap-1">
            <Slot {...slot} k="buttonSolid">
              <Button variant="solid" size="md">
                저장
              </Button>
            </Slot>
            <Slot {...slot} k="buttonOutline">
              <Button size="md">보통 버튼</Button>
            </Slot>
            <Slot {...slot} k="buttonGhost">
              <Button variant="subtle" size="md">
                취소
              </Button>
            </Slot>
          </div>
          <Slot {...slot} k="popup">
            <div className="box-pop w-48 bg-popover p-2 text-sm">
              <p className="rounded-md px-3 py-2 hover:bg-secondary">팝업 메뉴</p>
              <p className="rounded-md px-3 py-2 text-muted hover:bg-secondary">떠 있는 상자</p>
            </div>
          </Slot>
        </div>
      </div>
    </div>
  );
}

/** 견본 하나: 누르면 그 컴포넌트를 고르고, 고른 견본은 점선으로 둘러 보인다 */
function Slot({
  k,
  selected,
  onSelect,
  children,
  className,
}: {
  k: ThemeComponentKey;
  selected: ThemeComponentKey;
  onSelect: (k: ThemeComponentKey) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      // 안쪽 견본(메뉴 항목·태그)이 나중에 불려서 바깥 견본보다 우선한다
      onClickCapture={(e) => {
        e.preventDefault();
        onSelect(k);
      }}
      className={cx(
        "cursor-pointer rounded-md p-1.5 outline-offset-2",
        selected === k ? "outline-2 outline-dashed outline-muted" : "hover:outline hover:outline-dashed hover:outline-line-soft",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** 사이드바 위치를 보여 주는 작은 그림 */
function LayoutSketch({ nav }: { nav: NavPosition }) {
  const bar = {
    left: "top-1 bottom-1 left-1 w-3",
    right: "top-1 right-1 bottom-1 w-3",
    top: "top-1 right-1 left-1 h-2.5",
    bottom: "right-1 bottom-1 left-1 h-2.5",
  }[nav];
  return (
    <span aria-hidden className="relative block h-12 w-16 rounded-md border border-line-soft bg-paper">
      <span className={cx("absolute rounded-sm bg-current", bar)} />
    </span>
  );
}

function ColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (v: string | undefined) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <input
        type="color"
        aria-label={label}
        value={value ?? fallback}
        onChange={(e) => onChange(e.target.value)}
        className={cx("size-8 shrink-0 cursor-pointer border border-line-soft bg-transparent", !value && "opacity-40")}
      />
      <span className="min-w-0 flex-1">
        {label}
        <span className="block whitespace-nowrap text-muted tabular-nums">{value ?? "기본"}</span>
      </span>
      {value && (
        <button type="button" onClick={() => onChange(undefined)} className="text-muted hover:text-ink">
          기본으로
        </button>
      )}
    </div>
  );
}

function RangeField({
  label,
  range: [min, max],
  value,
  pill,
  unit,
  onChange,
}: {
  label: string;
  range: readonly [number, number];
  unit: string;
  value: number | undefined;
  /** 알약 모양을 고를 수 있는지 (모서리) */
  pill?: boolean;
  onChange: (v: number | undefined) => void;
}) {
  const isPill = value === PILL;
  return (
    <div className="text-xs">
      <div className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className="flex items-center gap-3">
          <span className="text-muted tabular-nums">{value === undefined ? "기본" : isPill ? "알약 모양" : `${value}${unit}`}</span>
          {value !== undefined && (
            <button type="button" onClick={() => onChange(undefined)} className="text-muted hover:text-ink">
              기본으로
            </button>
          )}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-4">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={value === undefined ? min : isPill ? max : value}
          disabled={isPill}
          onChange={(e) => onChange(Number(e.target.value))}
          // 정하지 않았을 땐 손잡이가 최솟값에 있어 최솟값을 누르면 onChange 가 안 불린다. 누르기만 해도 정해지게 한다.
          onPointerUp={(e) => value === undefined && onChange(Number(e.currentTarget.value))}
          className={cx("accent-ink min-w-0 flex-1", value === undefined && "opacity-40")}
        />
        {pill && (
          <label className="flex shrink-0 items-center gap-1.5 text-muted">
            <input
              type="checkbox"
              checked={isPill}
              onChange={(e) => onChange(e.target.checked ? PILL : max)}
              className="accent-ink size-3.5"
            />
            알약 모양
          </label>
        )}
      </div>
      <p className="mt-0.5 text-[11px] text-muted">
        {min}–{max}
        {unit} 까지
      </p>
    </div>
  );
}

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (v: T | undefined) => void;
}) {
  return (
    <div className="mt-6 text-xs">
      <p>{label}</p>
      <div className="seg mt-2 flex w-fit flex-wrap">
        {[{ value: undefined, label: "기본" }, ...options].map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cx("px-3 py-1.5 transition-colors", value === o.value ? "bg-ink text-paper" : "text-muted hover:text-ink")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
