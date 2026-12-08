"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint, FieldLabel, TextField } from "@/app/components/field";
import { cx } from "@/lib/cx";
import {
  contrast,
  DEFAULT_SETTINGS,
  HOME_NAME_MAX,
  HOME_TEXT_MAX,
  pointColor,
  pointText,
  RADIUS_BUTTON_MAX,
  RADIUS_CARD_MAX,
  RADIUS_PILL,
  SITE_DESCRIPTION_MAX,
  SITE_TITLE_MAX,
  THEME_FONTS,
  THEME_PRESETS,
  themeFromFile,
  themeToFile,
  themeVars,
  type SiteSettings,
  type ThemeSettings,
} from "@/lib/site-settings-shared";
import { removeFont, saveSite, uploadFont } from "./site-actions";

/** 고르는 대로 화면에 비춰 보는 테마. null 이면 걷어 내고 저장된 테마(/site-theme.css)로 돌아간다. */
function previewTheme(t: ThemeSettings | null) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(themeVars(t ?? DEFAULT_SETTINGS.theme))) {
    if (t) root.setProperty(k, v);
    else root.removeProperty(k);
  }
}

/** 테마를 JSON 파일로 내려받는다 */
function downloadTheme(t: ThemeSettings, name: string) {
  const blob = new Blob([JSON.stringify(themeToFile(t, name), null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "theme.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

/** 사이트 제목, 홈 화면 문구, 테마 색 (배포용). */
export function SiteSettingsForm({ initial }: { initial: SiteSettings & { fontVersion: number | null } }) {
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
  const ownColors = Object.keys(theme.colors).length;
  const pill = theme.radius.button === RADIUS_PILL;
  const fileInput = useRef<HTMLInputElement>(null);

  // 올린 글꼴. 파일은 올리는 즉시 저장되고, 테마에서 "올린 글꼴"을 골라 저장해야 사이트에 쓰인다.
  const [fontVersion, setFontVersion] = useState(initial.fontVersion);
  const [fontPending, startFont] = useTransition();
  const [confirmFont, setConfirmFont] = useState(false);
  const fontInput = useRef<HTMLInputElement>(null);

  // 새로 올린 글꼴을 새로 고치기 전에도 미리 보이게 한다 (/site-theme.css 의 @font-face 는 다음에 페이지를 열 때 바뀐다).
  useEffect(() => {
    if (!fontVersion) return;
    const face = new FontFace("site-font", `url(/site-font?v=${fontVersion})`);
    document.fonts.add(face);
    face.load().catch(() => {});
    return () => {
      document.fonts.delete(face);
    };
  }, [fontVersion]);

  function uploadFontFile(file: File) {
    startFont(async () => {
      setMessage(undefined);
      const form = new FormData();
      form.set("font", file);
      const r = await uploadFont(form);
      if (r.error) return setMessage({ text: r.error });
      setFontVersion(r.version ?? Date.now());
      setTheme((t) => ({ ...t, font: "custom" }));
      setMessage({ ok: true, text: "글꼴을 올렸습니다. 저장하면 사이트에 적용됩니다." });
    });
  }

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
            <FieldLabel>테마</FieldLabel>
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
                value={theme.paper}
                onChange={(e) => setTheme((t) => ({ ...t, paper: e.target.value }))}
                className="size-8 cursor-pointer border border-line-soft bg-transparent"
              />
              바탕색
            </label>
            <label className="flex items-center gap-2">
              <input
                type="color"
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

          {ownColors > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              테마 파일에서 정한 세부 색 {ownColors}개를 쓰고 있습니다.
              <button
                type="button"
                onClick={() => setTheme((t) => ({ ...t, colors: {} }))}
                className="text-ink underline underline-offset-4"
              >
                세부 색 지우기
              </button>
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4 text-xs text-muted">
            <label className="flex items-center gap-3">
              카드 모서리
              <input
                type="range"
                min={0}
                max={RADIUS_CARD_MAX}
                value={theme.radius.card}
                onChange={(e) => setTheme((t) => ({ ...t, radius: { ...t.radius, card: Number(e.target.value) } }))}
                className="w-32 accent-ink"
              />
              <span className="w-9 tabular-nums">{theme.radius.card}px</span>
            </label>
            <label className="flex items-center gap-3">
              버튼 모서리
              <input
                type="range"
                min={0}
                max={RADIUS_BUTTON_MAX}
                value={pill ? RADIUS_BUTTON_MAX : theme.radius.button}
                disabled={pill}
                onChange={(e) => setTheme((t) => ({ ...t, radius: { ...t.radius, button: Number(e.target.value) } }))}
                className="w-32 accent-ink disabled:opacity-40"
              />
              <span className="w-9 tabular-nums">{pill ? "" : `${theme.radius.button}px`}</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pill}
                onChange={(e) =>
                  setTheme((t) => ({ ...t, radius: { ...t.radius, button: e.target.checked ? RADIUS_PILL : RADIUS_BUTTON_MAX } }))
                }
                className="size-4 accent-ink"
              />
              알약 모양 버튼
            </label>
          </div>

          <div className="seg mt-6 flex w-fit text-xs">
            {THEME_FONTS.filter((f) => f.key !== "custom" || fontVersion || theme.font === "custom").map((f) => (
              <label
                key={f.key}
                className={cx(
                  "cursor-pointer px-4 py-2 transition-colors",
                  theme.font === f.key ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
                style={{ fontFamily: f.css }}
              >
                <input
                  type="radio"
                  name="font"
                  value={f.key}
                  checked={theme.font === f.key}
                  onChange={() => setTheme((t) => ({ ...t, font: f.key }))}
                  className="sr-only"
                />
                {f.label}
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              ref={fontInput}
              type="file"
              accept=".woff2,.woff,.ttf,.otf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) uploadFontFile(file);
              }}
            />
            <Button size="sm" disabled={fontPending} onClick={() => fontInput.current?.click()}>
              {fontPending ? "올리는 중…" : fontVersion ? "다른 글꼴 올리기" : "글꼴 파일 올리기"}
            </Button>
            {fontVersion && (
              <Button size="sm" variant="subtle" disabled={fontPending} onClick={() => setConfirmFont(true)}>
                올린 글꼴 지우기
              </Button>
            )}
          </div>
          <FieldHint className="mt-2">
            프리텐다드와 올린 글꼴 말고는 보는 사람 기기에 깔린 글꼴로 보입니다. 글꼴 파일은 WOFF2·WOFF·TTF·OTF, 20MB 까지이고, 웹에
            써도 되는 글꼴인지 라이선스를 확인하세요.
          </FieldHint>
          <ConfirmDialog
            open={confirmFont}
            title="올린 글꼴을 지울까요?"
            message="올린 글꼴을 고른 테마는 프리텐다드로 보입니다."
            confirmLabel="지우기"
            pending={fontPending}
            onCancel={() => setConfirmFont(false)}
            onConfirm={() =>
              startFont(async () => {
                const r = await removeFont();
                if (r.error) return setMessage({ text: r.error });
                setFontVersion(null);
                setTheme((t) => (t.font === "custom" ? { ...t, font: DEFAULT_SETTINGS.theme.font } : t));
                setConfirmFont(false);
              })
            }
          />

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => fileInput.current?.click()}>
              테마 파일 불러오기
            </Button>
            <Button size="sm" onClick={() => downloadTheme(theme, initial.title)}>
              테마 파일 내보내기
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > 64 * 1024) return setMessage({ text: "테마 파일이 너무 큽니다." });
                const r = themeFromFile(await file.text());
                if ("error" in r) return setMessage({ text: `테마 파일을 읽지 못했습니다: ${r.error}` });
                setTheme(r.theme);
                setMessage({ ok: true, text: "테마 파일을 불러왔습니다. 저장해야 적용됩니다." });
              }}
            />
          </div>
          <FieldHint className="mt-2">
            지금 테마를 JSON 파일로 내보내 고치거나, 다른 사람이 만든 테마 파일을 불러올 수 있습니다.
          </FieldHint>
          <div className="mt-6">
            <ButtonLink size="sm" href="/settings/theme">
              테마 세부 편집 →
            </ButtonLink>
          </div>
          <FieldHint className="mt-2">버튼·상자·입력칸·사이드바를 하나씩 고치고, 사이드바 위치를 바꿉니다.</FieldHint>
          <input type="hidden" name="theme" value={JSON.stringify(theme)} />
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
