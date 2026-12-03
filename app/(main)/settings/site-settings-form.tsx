"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { FieldHint, FieldLabel, TextField } from "@/app/components/field";
import { cx } from "@/lib/cx";
import {
  contrast,
  HOME_NAME_MAX,
  HOME_TEXT_MAX,
  pointColor,
  pointText,
  SITE_DESCRIPTION_MAX,
  SITE_TITLE_MAX,
  THEME_PRESETS,
  themeVars,
  type SiteSettings,
  type ThemeSettings,
} from "@/lib/site-settings-shared";
import { saveSite } from "./site-actions";

/** 고르는 대로 화면에 비춰 보는 테마 색. null 이면 걷어 내고 저장된 색(/site-theme.css)으로 돌아간다. */
function previewTheme(t: ThemeSettings | null) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(themeVars(t ?? { paper: "#ffffff", ink: "#000000", point: null, corners: "round" }))) {
    if (t) root.setProperty(k, v);
    else root.removeProperty(k);
  }
}

const CORNERS = [
  ["round", "둥근 모서리"],
  ["square", "각진 모서리"],
] as const;

/** 사이트 제목, 홈 화면 문구, 테마 색 (배포용). */
export function SiteSettingsForm({ initial }: { initial: SiteSettings }) {
  const [theme, setTheme] = useState(initial.theme);
  const [message, setMessage] = useState<{ ok?: boolean; text: string }>();
  const [pending, start] = useTransition();
  // 저장한 색. 다른 화면으로 가도 새로 고치기 전까지는 /site-theme.css 가 옛 색이라 이 색을 남겨 둔다.
  const saved = useRef<ThemeSettings | null>(null);

  useEffect(() => {
    previewTheme(theme);
  }, [theme]);
  useEffect(() => () => previewTheme(saved.current), []);

  const ratio = contrast(theme.paper, theme.ink);
  const pointRatio = contrast(pointColor(theme), pointText(theme));
  const preset = THEME_PRESETS.find((p) => p.paper === theme.paper && p.ink === theme.ink)?.key;

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Site</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">사이트 이름과 홈 화면, 색을 정합니다. 회원 모두에게 같이 보입니다.</p>

      <form
        className="mt-8 flex flex-col gap-8"
        action={(form) =>
          start(async () => {
            setMessage(undefined);
            const r = await saveSite(form);
            if (r.error) return setMessage({ text: r.error });
            saved.current = theme;
            setMessage({ ok: true, text: "저장했습니다." });
          })
        }
      >
        <TextField
          label="사이트 제목"
          hint="로그인 화면, 홈, 브라우저 탭, 홈 화면 아이콘 이름에 쓰입니다."
          name="title"
          maxLength={SITE_TITLE_MAX}
          defaultValue={initial.title}
          required
        />

        <TextField
          label="사이트 설명"
          hint="링크를 공유할 때 미리보기에 제목과 같이 나오는 한두 줄 소개입니다. 비우면 홈 문구를 씁니다."
          name="description"
          maxLength={SITE_DESCRIPTION_MAX}
          defaultValue={initial.description}
        />

        <div className="grid gap-8 md:grid-cols-2">
          <TextField
            label="홈 · 대제목"
            hint="홈 가운데 상자의 굵은 제목 줄"
            name="homeName"
            maxLength={HOME_NAME_MAX}
            defaultValue={initial.homeName}
            required
          />
          <label className="block">
            <FieldLabel>홈 · 시작일</FieldLabel>
            <input type="date" name="homeSince" defaultValue={initial.homeSince ?? ""} className="field" />
            <FieldHint>이 날부터 며칠째인지 홈에 보여 줍니다. 비우면 숨깁니다.</FieldHint>
          </label>
        </div>

        <label className="block">
          <FieldLabel>홈 · 문구</FieldLabel>
          <textarea
            name="homeText"
            rows={3}
            maxLength={HOME_TEXT_MAX}
            defaultValue={initial.homeText}
            className="field resize-y leading-relaxed"
            required
          />
          <FieldHint>줄을 바꾸면 홈에서도 줄이 바뀝니다.</FieldHint>
        </label>

        <fieldset>
          <legend>
            <FieldLabel>테마 색</FieldLabel>
          </legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {THEME_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={preset === p.key}
                onClick={() => setTheme((t) => ({ ...t, paper: p.paper, ink: p.ink }))}
                className={cx(
                  "flex items-center gap-2 border px-3 py-2 text-xs transition-colors",
                  preset === p.key ? "border-transparent bg-line-soft text-ink" : "border-transparent bg-wash text-muted hover:bg-line-soft",
                )}
                style={{ borderRadius: "var(--theme-radius-btn)" }}
              >
                <span
                  aria-hidden
                  className="flex size-5 items-center justify-center rounded-full border border-line-soft"
                  style={{ background: p.paper }}
                >
                  <span className="size-2.5 rounded-full" style={{ background: p.ink }} />
                </span>
                {p.label}
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-6 text-xs text-muted">
            <label className="flex items-center gap-2">
              <input
                type="color"
                name="paper"
                value={theme.paper}
                onChange={(e) => setTheme((t) => ({ ...t, paper: e.target.value }))}
                className="size-8 cursor-pointer border border-line-soft bg-transparent"
              />
              바탕색
            </label>
            <label className="flex items-center gap-2">
              <input
                type="color"
                name="ink"
                value={theme.ink}
                onChange={(e) => setTheme((t) => ({ ...t, ink: e.target.value }))}
                className="size-8 cursor-pointer border border-line-soft bg-transparent"
              />
              글자색
            </label>
            <span className={cx("tabular-nums", ratio < 4.5 && "text-danger")}>
              대비 {ratio.toFixed(1)} : 1{ratio < 4.5 && " · 글자가 잘 안 읽힐 수 있습니다 (4.5 이상 권장)"}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-muted">
            <label className="flex items-center gap-2">
              <input
                type="color"
                value={pointColor(theme)}
                onChange={(e) => setTheme((t) => ({ ...t, point: e.target.value }))}
                className="size-8 cursor-pointer border border-line-soft bg-transparent"
              />
              포인트 색
            </label>
            <input type="hidden" name="point" value={theme.point ?? ""} />
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={theme.point === null}
                onChange={(e) => setTheme((t) => ({ ...t, point: e.target.checked ? null : t.ink }))}
                className="size-4 accent-ink"
              />
              글자색과 같게
            </label>
            <span className="flex items-center gap-2">
              <span className="bg-ink text-paper rounded-[var(--theme-radius-btn)] px-3 py-1">미리 보기</span>
              <span className="hl" aria-pressed="true">
                형광펜
              </span>
            </span>
            {pointRatio < 3 && (
              <span className="tabular-nums text-danger">
                버튼 글자 대비 {pointRatio.toFixed(1)} : 1 · 버튼 글자가 잘 안 읽힐 수 있습니다
              </span>
            )}
          </div>
          <FieldHint className="mt-2">채운 버튼, 고른 탭·태그, 체크 상자, 형광펜 색입니다.</FieldHint>

          <div className="seg mt-5 flex w-fit text-xs">
            {CORNERS.map(([key, label]) => (
              <label
                key={key}
                className={cx(
                  "cursor-pointer px-4 py-2 transition-colors",
                  theme.corners === key ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
              >
                <input
                  type="radio"
                  name="corners"
                  value={key}
                  checked={theme.corners === key}
                  onChange={() => setTheme((t) => ({ ...t, corners: key }))}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
          <FieldHint className="mt-3">고르는 대로 화면에 미리 보입니다. 저장해야 다른 사람에게도 바뀝니다.</FieldHint>
        </fieldset>

        <div className="flex items-center gap-4">
          <Button type="submit" variant="solid" size="md" disabled={pending}>
            {pending ? "저장 중…" : "저장"}
          </Button>
          {message && (
            <p role="status" className={cx("text-xs", message.ok ? "text-muted" : "text-danger")}>
              {message.text}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
