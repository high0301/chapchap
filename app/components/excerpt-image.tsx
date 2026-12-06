"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { domToBlob } from "modern-screenshot";
import { Button } from "./button";
import { Spinner } from "./spinner";
import { cx } from "@/lib/cx";

/** 발췌 이미지의 폭(CSS px). 휴대폰 화면에서 읽기 좋은 폭으로 고정해, 어느 기기에서 만들어도 같은 모양이 된다. */
const WIDTH = 480;
/** 브라우저가 그릴 수 있는 캔버스 크기 안에 들도록 배율을 줄인다 (iOS Safari 는 약 1,670만 화소, 한 변 1만 6천 픽셀 남짓) */
const MAX_SIDE = 16000;
const MAX_AREA = 16_000_000;

/** 휴대폰(터치 화면)에서 이미지 파일을 공유할 수 있는지. PC 는 공유가 되더라도 다운로드만 쓴다. */
function canShareOnPhone() {
  return (
    matchMedia("(pointer: coarse)").matches &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([new Uint8Array(1)], "x.png", { type: "image/png" })] })
  );
}

/**
 * 고른 범위를 이미지(PNG)로 만들어 보여 주고, 다운로드하거나(PC 는 다운로드만) 휴대폰 공유 창으로 보낸다.
 * children 은 이미지에 담을 내용이다. 화면 밖에 폭을 고정해 그린 뒤 찍고, 미리보기는 찍은 이미지를 그대로 보여 준다.
 */
export function ExcerptImageDialog({
  title,
  subtitle,
  fileName,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  /** 확장자 없이 */
  fileName: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const node = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [phone, setPhone] = useState(false);
  const [shareError, setShareError] = useState<string>();
  // 배포용: 사이트 이름은 Settings 에서 정하므로, 페이지에 들어 있는 링크 미리보기 사이트 이름(og:site_name)을 쓴다.
  const [siteName, setSiteName] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhone(canShareOnPhone());
    setSiteName(document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content ?? "");
  }, []);

  // 화면 밖에 그린 내용을 찍는다. 글꼴과 이미지(아바타·이모지)를 다 받은 뒤에 찍어야 빠지지 않는다.
  // 배포용: 사이트 이름을 읽은 뒤에 찍는다.
  useEffect(() => {
    if (siteName === null) return;
    let cancelled = false;
    let made: string | null = null;
    (async () => {
      const el = node.current;
      if (!el) return;
      try {
        await document.fonts.ready;
        // 아바타는 loading="lazy" 라, 화면 밖에 그린 이 내용에서는 Safari(iOS)가 끝내 받지 않아 기다림이 끝나지 않았다.
        // 바로 받게 바꾸고, 받기를 마치거나 실패할 때까지(최대 10초) 기다린다.
        await Promise.all(
          [...el.querySelectorAll("img")].map((img) => {
            img.loading = "eager";
            if (img.complete) return null;
            return Promise.race([
              new Promise((resolve) => {
                img.addEventListener("load", resolve, { once: true });
                img.addEventListener("error", resolve, { once: true });
              }),
              new Promise((resolve) => setTimeout(resolve, 10_000)),
            ]);
          }),
        );
        const { width, height } = el.getBoundingClientRect();
        const scale = Math.min(2, MAX_SIDE / height, Math.sqrt(MAX_AREA / (width * height)));
        const blob = await domToBlob(el, {
          scale,
          type: "image/png",
          backgroundColor: getComputedStyle(el).backgroundColor,
        });
        if (cancelled) return;
        made = URL.createObjectURL(blob);
        setFile(new File([blob], `${fileName}.png`, { type: "image/png" }));
        setUrl(made);
      } catch {
        if (!cancelled) setError("이미지를 만들지 못했습니다.");
      }
    })();
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [fileName, siteName]);

  function download() {
    if (!url || !file) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  }

  async function share() {
    if (!file) return;
    setShareError(undefined);
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // 공유 창을 그냥 닫았다
      setShareError("공유하지 못했습니다. 이미지 다운로드를 써 보세요.");
    }
  }

  return (
    <>
      <dialog
        ref={dialog}
        aria-label="발췌 이미지"
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        onClick={(e) => e.target === dialog.current && onClose()}
        className="m-auto max-h-[calc(100dvh-24px)] w-[min(560px,calc(100vw-24px))] max-w-none overflow-hidden rounded-xl border border-line bg-paper p-0 text-ink backdrop:bg-ink/40"
      >
        <div className="flex max-h-[calc(100dvh-26px)] flex-col">
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-3">
            <p className="label-caps text-[11px] text-muted">발췌 이미지</p>
            <button onClick={onClose} aria-label="닫기" className="text-lg leading-none text-muted hover:text-ink">
              ×
            </button>
          </div>
          <div className="thin-scroll min-h-40 flex-1 overflow-y-auto bg-wash/60 p-4">
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="발췌 이미지 미리보기" className="mx-auto w-full max-w-[480px] rounded-lg border border-line-soft" />
            ) : error ? (
              <p className="py-10 text-center text-sm text-danger">{error}</p>
            ) : (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
                <Spinner className="size-4" /> 이미지를 만드는 중…
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft px-5 py-3">
            {shareError && <p className="mr-auto text-xs text-danger">{shareError}</p>}
            <Button size="md" variant={phone ? "outline" : "solid"} disabled={!file} onClick={download}>
              이미지 다운로드
            </Button>
            {phone && (
              <Button size="md" variant="solid" disabled={!file} onClick={share}>
                공유
              </Button>
            )}
          </div>
        </div>
      </dialog>

      {/* 찍을 내용: 화면 밖에 폭을 고정해 그린다 */}
      {createPortal(
        <div aria-hidden className="pointer-events-none fixed top-0 left-[-10000px]">
          <div ref={node} style={{ width: WIDTH }} className="bg-paper px-7 pt-7 pb-5 text-ink">
            <header className="border-b border-line pb-4">
              {subtitle && <p className="text-[11px] tracking-wider text-muted tabular-nums">{subtitle}</p>}
              <h2 className="mt-0.5 text-[17px] font-semibold">{title}</h2>
            </header>
            <div className="py-6">{children}</div>
            <footer className="border-t border-line-soft pt-3 text-right text-[10px] tracking-wider text-muted">{siteName}</footer>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** 발췌 범위: 처음 누른 줄과 마지막 누른 줄 (순서는 상관없다) */
export type ExcerptRange = { start: number; end: number | null };

/** 범위를 고르는 동안 화면 아래에 띄우는 안내 줄 */
export function ExcerptBar({
  range,
  count,
  max,
  unit,
  onMake,
  onCancel,
  className,
}: {
  range: ExcerptRange | null;
  count: number;
  max: number;
  /** "줄" · "개" 등 */
  unit: string;
  onMake: () => void;
  onCancel: () => void;
  /** 띄울 높이 (bottom-*). 없으면 화면 맨 아래 */
  className?: string;
}) {
  const message = !range
    ? "발췌할 첫 부분을 누르세요"
    : range.end === null
      ? "마지막 부분을 누르세요"
      : count > max
        ? `한 번에 ${max}${unit}까지 고를 수 있습니다 (지금 ${count}${unit})`
        : `${count}${unit} 골랐습니다`;
  return (
    <div
      className={cx(
        "fixed left-1/2 z-30 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-full border border-line bg-paper px-4 py-2.5 text-xs shadow-[0_2px_10px_rgba(0,0,0,0.08)]",
        className ?? "bottom-[max(1.25rem,env(safe-area-inset-bottom))]",
      )}
    >
      <span className={count > max ? "text-danger" : "text-muted"}>{message}</span>
      {range?.end != null && count <= max && (
        <Button size="sm" variant="solid" onClick={onMake}>
          이미지 만들기
        </Button>
      )}
      <Button size="sm" variant="subtle" onClick={onCancel}>
        취소
      </Button>
    </div>
  );
}

/** 누른 자리로 범위를 넓힌다: 첫 번째는 시작, 두 번째는 끝, 그다음은 새로 시작 */
export function nextRange(range: ExcerptRange | null, index: number): ExcerptRange {
  if (!range || range.end !== null) return { start: index, end: null };
  return { start: range.start, end: index };
}

/** 범위의 앞·뒤 (순서대로) */
export function rangeBounds(range: ExcerptRange | null): [number, number] | null {
  if (!range) return null;
  const end = range.end ?? range.start;
  return [Math.min(range.start, end), Math.max(range.start, end)];
}

/** 발췌 아이콘: 가위 */
export function ExcerptGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="4" cy="4" r="2" />
      <circle cx="4" cy="12" r="2" />
      <path d="M5.6 5.2 14 12M5.6 10.8 14 4" strokeLinecap="round" />
    </svg>
  );
}
