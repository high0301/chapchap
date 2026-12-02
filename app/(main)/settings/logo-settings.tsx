"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint, FieldLabel } from "@/app/components/field";
import { cn } from "@/lib/utils";
import { logoCss } from "@/lib/site-settings-shared";
import { removeLogo, setLogoTint, uploadLogo } from "./site-actions";

/**
 * 사이드바의 로고(.site-logo)를 새로 고치지 않고 바로 바꿔 보인다.
 * /site-theme.css 는 페이지를 새로 열 때 다시 받으므로, 그 전까지만 이 <style> 이 덮어쓴다.
 */
function previewLogo(version: number | null, tint: boolean) {
  let el = document.getElementById("site-logo-preview");
  if (!el) {
    el = document.createElement("style");
    el.id = "site-logo-preview";
    document.head.append(el);
  }
  el.textContent = version
    ? logoCss(version, tint)
    : ".site-logo { background: currentColor; mask: url(/logo.svg) center / contain no-repeat; }";
}

/** 로고 이미지 (배포용). 사이드바, 브라우저 탭, 홈 화면 아이콘에 쓰인다. */
export function LogoSettings({ version: initialVersion, tint: initialTint }: { version: number | null; tint: boolean }) {
  const [version, setVersion] = useState(initialVersion);
  const [tint, setTint] = useState(initialTint);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function upload(file: File) {
    start(async () => {
      setError(undefined);
      const form = new FormData();
      form.set("logo", file);
      const r = await uploadLogo(form);
      if (r.error) return setError(r.error);
      setVersion(r.version ?? Date.now());
      previewLogo(r.version ?? Date.now(), tint);
    });
  }

  function changeTint(next: boolean) {
    setTint(next);
    previewLogo(version, next);
    start(async () => {
      const r = await setLogoTint(next);
      if (r.error) setError(r.error);
    });
  }

  const src = version ? `/site-logo?v=${version}` : "/logo.svg";

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Logo</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        사이드바, 브라우저 탭, 홈 화면 아이콘에 쓰이는 로고입니다. 정사각형에 가까운 PNG(배경 투명)가 가장 잘 어울립니다.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-4">
          {/* 사이드바에 보이는 그대로 (칠하기면 글자색) */}
          <span className="flex size-20 items-center justify-center rounded-lg border border-border bg-background text-foreground">
            <span
              aria-hidden
              className="size-12"
              style={
                tint || !version
                  ? { background: "currentColor", mask: `url(${src}) center / contain no-repeat` }
                  : { background: `url(${src}) center / contain no-repeat` }
              }
            />
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
          <Button size="md" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "올리는 중…" : version ? "다른 로고 올리기" : "로고 올리기"}
          </Button>
          {version && (
            <Button size="md" variant="subtle" disabled={pending} onClick={() => setConfirming(true)}>
              기본 로고로 되돌리기
            </Button>
          )}
        </div>
      </div>

      {version && (
        <div className="mt-6">
          <FieldLabel>로고 색</FieldLabel>
          <div className="seg mt-2 flex w-fit text-xs">
            {(
              [
                [true, "글자색으로 칠하기"],
                [false, "원래 색 그대로"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={tint === value}
                disabled={pending}
                onClick={() => changeTint(value)}
                className={cn(
                  "px-4 py-2 transition-colors",
                  tint === value ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <FieldHint>칠하기는 그림의 모양만 살려 테마 글자색 한 가지로 칠합니다. 배경이 투명한 그림일 때 어울립니다.</FieldHint>
        </div>
      )}

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}

      <ConfirmDialog
        open={confirming}
        title="기본 로고로 되돌릴까요?"
        message="올린 로고는 지워집니다."
        confirmLabel="되돌리기"
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await removeLogo();
            if (r.error) return setError(r.error);
            setVersion(null);
            previewLogo(null, tint);
            setConfirming(false);
          })
        }
      />
    </section>
  );
}
