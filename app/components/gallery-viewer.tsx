"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Paperclip, Share2 } from "lucide-react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Keyboard, Mousewheel } from "swiper/modules";
import "swiper/css";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { galleryImageUrl, type GalleryThumb } from "@/lib/types";
import { cx } from "@/lib/cx";
import { EmojiText } from "./emoji-text";

/**
 * 갤러리 게시물을 크게 보는 모달. Esc / 바깥 클릭 / 닫기로 닫힌다.
 * 여러 장이면 가로로 밀어서 넘기고, 다음 장이 옆에 살짝(1.2장) 보인다.
 * aside 는 오른쪽(모바일은 아래) 정보 칸. 모바일에서는 모달 전체가 세로로 스크롤된다.
 * 배포용: shadcn/ui Dialog 를 쓴다.
 */
export function GalleryViewer({ image, onClose, aside }: { image: GalleryThumb | null; onClose: () => void; aside?: ReactNode }) {
  const [index, setIndex] = useState(0);

  const photos = image?.photos ?? [];
  const many = photos.length > 1;
  const current = photos[Math.min(index, photos.length - 1)];

  return (
    <Dialog open={!!image} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="block max-h-[calc(100dvh-24px)] w-[min(1100px,calc(100vw-24px))] max-w-none gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <DialogTitle className="sr-only">{image?.caption || "갤러리 이미지"}</DialogTitle>
        <DialogDescription className="sr-only">갤러리 이미지를 크게 봅니다. 여러 장이면 옆으로 넘깁니다.</DialogDescription>
        {image && current && (
          <div className="thin-scroll flex max-h-[calc(100dvh-26px)] flex-col overflow-y-auto md:flex-row md:overflow-hidden">
            <div className="relative min-w-0 shrink-0 bg-wash/60 py-3 md:flex md:flex-1 md:items-center">
              <Swiper
                // 게시물이 바뀌면 첫 장부터 다시 시작한다.
                key={image.id}
                modules={[Keyboard, Mousewheel]}
                slidesPerView={many ? 1.2 : 1}
                spaceBetween={12}
                slidesOffsetBefore={many ? 12 : 0}
                slidesOffsetAfter={many ? 12 : 0}
                keyboard={{ enabled: true }}
                mousewheel={{ enabled: many, forceToAxis: true }}
                onSlideChange={(s) => setIndex(s.activeIndex)}
                onSwiper={() => setIndex(0)}
                className={many ? "w-full" : "w-full px-3"}
              >
                {photos.map((p, i) => (
                  <SwiperSlide key={p.id}>
                    {/* 높이를 화면에 맞춰 고정하고, 이미지는 그 안에 비율대로 들어간다. */}
                    {/* 여러 장이면 칸마다 바탕을 깔아, 세로로 긴 이미지여도 옆 장이 걸쳐 보인다는 게 드러난다. */}
                    <div
                      className={`flex h-[min(58dvh,560px)] items-center justify-center md:h-[min(80dvh,860px)] ${
                        many ? "box-soft bg-paper" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={galleryImageUrl(p.id, 1600)}
                        alt={image.caption ? `${image.caption} (${i + 1}/${photos.length})` : ""}
                        width={p.width}
                        height={p.height}
                        loading={i < 2 ? "eager" : "lazy"}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
              {/* 모바일은 정보 칸이 이미지 아래로 내려가므로 닫기를 위에도 둔다. */}
              <button
                onClick={onClose}
                aria-label="닫기"
                className="absolute top-4 right-4 z-10 flex size-8 items-center justify-center rounded-full bg-ink/70 text-lg leading-none text-paper md:hidden"
              >
                ×
              </button>
              {many && (
                <span className="pointer-events-none absolute right-4 bottom-4 z-10 rounded-full bg-ink/70 px-2.5 py-0.5 text-[11px] text-paper tabular-nums">
                  {index + 1} / {photos.length}
                </span>
              )}
            </div>
            <div className="flex w-full shrink-0 flex-col gap-4 p-5 md:thin-scroll md:w-72 md:overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-sm leading-relaxed break-words whitespace-pre-wrap">
                  {image.caption ? <EmojiText text={image.caption} /> : <span className="text-muted">설명 없음</span>}
                </p>
                <button onClick={onClose} aria-label="닫기" className="-mt-1 text-lg leading-none text-muted hover:text-ink">
                  ×
                </button>
              </div>
              <div className="flex items-center gap-4">
                <a
                  href={galleryImageUrl(current.id)}
                  target="_blank"
                  rel="noopener"
                  className="label-caps text-[10px] text-muted hover:text-ink"
                >
                  원본 보기 ↗
                </a>
                {/* 게시물이 바뀌면 메뉴를 닫는다 */}
                <ShareMenu key={image.id} imageId={image.id} photoId={current.id} />
              </div>
              {aside}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** 이미지 파일을 공유할 수 있는 브라우저인지 (주로 휴대폰). 원본이 WebP 라 WebP 파일로 확인한다. */
function canShareImages() {
  return (
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([new Uint8Array(1)], "x.webp", { type: "image/webp" })] })
  );
}

const MENU_ITEM =
  "flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-wash hover:text-ink disabled:opacity-50";

/**
 * 공유: 누르면 작은 떠 있는 메뉴에서 "링크 복사"(이 게시물이 팝업으로 바로 열리는 주소)와 "휴대폰 공유"(지금 보는
 * 사진의 원본 파일을 기기의 공유 창으로)를 아이콘으로 고른다. 휴대폰 공유는 이미지 파일 공유를 못 하는 브라우저에서는 숨긴다.
 * 원본을 받는 동안 시간이 걸리면 Safari 가 공유를 막을 수 있어서(NotAllowedError), 받아 둔 파일을 남겨 두고
 * 한 번 더 누르면 바로 공유한다.
 */
function ShareMenu({ imageId, photoId }: { imageId: number; photoId: number }) {
  const [menu, setMenu] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "retry" | "error">("idle");
  const ready = useRef<{ id: number; file: File } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // 서버에는 navigator 가 없으므로 화면에 붙은 뒤에 확인한다.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCanShare(canShareImages()), []);
  // 다른 사진으로 넘어가면 휴대폰 공유 상태를 처음으로 돌린다.
  const [shownId, setShownId] = useState(photoId);
  if (shownId !== photoId) {
    setShownId(photoId);
    setState("idle");
  }

  // 메뉴 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/gallery?image=${imageId}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function shareFile() {
    try {
      let file = ready.current?.id === photoId ? ready.current.file : null;
      if (!file) {
        setState("loading");
        const res = await fetch(galleryImageUrl(photoId));
        if (!res.ok) throw new Error(String(res.status));
        file = new File([await res.blob()], `gallery-${photoId}.webp`, { type: "image/webp" });
        ready.current = { id: photoId, file };
      }
      await navigator.share({ files: [file] });
      setState("idle");
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return setState("idle"); // 공유 창을 그냥 닫았다
      setState(name === "NotAllowedError" && ready.current?.id === photoId ? "retry" : "error");
    }
  }

  const copyLabel = copied === null ? "링크 복사" : copied ? "링크를 복사했습니다" : "링크를 복사하지 못했습니다";
  const shareLabel = { idle: "휴대폰 공유", loading: "준비 중…", retry: "한 번 더 눌러 공유", error: "공유하지 못했습니다" }[state];
  return (
    <div ref={box} className="relative flex">
      <button
        type="button"
        aria-expanded={menu}
        onClick={() => {
          setMenu((m) => !m);
          setCopied(null);
        }}
        className="label-caps text-[10px] text-muted hover:text-ink"
      >
        공유
      </button>
      {menu && (
        <div className="absolute top-full left-0 z-20 mt-1.5 flex rounded-lg border border-line bg-paper p-0.5 shadow-sm">
          <button type="button" onClick={copyLink} aria-label={copyLabel} title={copyLabel} className={MENU_ITEM}>
            {copied ? <Check aria-hidden className="size-4" /> : <Paperclip aria-hidden className="size-4" />}
          </button>
          {canShare && (
            <button
              type="button"
              onClick={shareFile}
              disabled={state === "loading"}
              aria-label={shareLabel}
              title={shareLabel}
              className={cx(MENU_ITEM, state === "retry" && "text-ink ring-1 ring-ink")}
            >
              <Share2 aria-hidden className="size-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
