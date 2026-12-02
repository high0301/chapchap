"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode, Mousewheel } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import "swiper/css/free-mode";
import { GalleryViewer } from "@/app/components/gallery-viewer";
import { galleryImageUrl, type GalleryThumb } from "@/lib/types";

const THUMB = 40;
const GAP = 8;
/** 접혀 있을 때 다음 장이 비어져 나오는 폭. 기울이지 않고 가지런히 겹쳐 쌓는다. */
const PEEK = 8;
/** 접혀 있을 때 쌓여 보이는 장수. 나머지는 맨 아래 장 밑에 숨는다. */
const PILE = 5;
/** 그림자가 잘리지 않게 둘레에 두는 여백 */
const PAD = 4;

/**
 * 로그 제목 옆에 사진 더미처럼 쌓아 두는 갤러리 섬네일.
 * 누르면 옆으로 펼쳐지고, 헤더 너비의 40% 를 넘으면 그 안에서 밀어서 넘겨 본다.
 */
export function GalleryStack({
  logId,
  images,
  showGalleryLink = true,
}: {
  logId: number;
  images: GalleryThumb[];
  /** "갤러리에서 보기" 링크. 갤러리를 열어 두지 않은 방문자에게는 숨긴다. */
  showGalleryLink?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const swiperRef = useRef<SwiperInstance | null>(null);
  const n = images.length;

  useEffect(() => {
    const s = swiperRef.current;
    if (!s) return;
    s.allowTouchMove = open;
    if (!open) s.slideTo(0, 400);
  }, [open]);

  if (n === 0) return null;

  const piled = Math.min(n, PILE);
  const width = (open ? n * THUMB + (n - 1) * GAP : THUMB + (piled - 1) * PEEK) + PAD * 2;
  const index = viewing === null ? -1 : images.findIndex((i) => i.id === viewing);
  const current = index >= 0 ? images[index] : null;

  return (
    <div className="flex min-w-0 shrink items-center gap-1.5" style={{ maxWidth: "40%" }}>
      <div
        className="min-w-0 transition-[width] duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
        style={{ width, maxWidth: "100%" }}
      >
        <Swiper
          modules={[FreeMode, Mousewheel]}
          slidesPerView="auto"
          spaceBetween={GAP}
          freeMode={{ enabled: true, momentumRatio: 0.6 }}
          mousewheel={{ enabled: true }}
          allowTouchMove={false}
          onSwiper={(s) => (swiperRef.current = s)}
          style={{ padding: PAD }}
          aria-label={`이어진 갤러리 이미지 ${n}장`}
        >
          {images.map((img, i) => {
            // 접혀 있으면 모든 장을 첫 장 자리로 끌어와 PEEK 만큼씩만 비켜 쌓는다.
            const shift = open ? 0 : -i * (THUMB + GAP) + Math.min(i, PILE - 1) * PEEK;
            return (
              <SwiperSlide key={img.id} style={{ width: THUMB, zIndex: n - i }}>
                <button
                  type="button"
                  onClick={() => (open ? setViewing(img.id) : setOpen(true))}
                  tabIndex={open || i === 0 ? 0 : -1}
                  aria-label={open ? (img.caption ?? `이미지 ${i + 1} 크게 보기`) : `갤러리 이미지 ${n}장 펼치기`}
                  title={open ? (img.caption ?? undefined) : undefined}
                  className="block size-10 overflow-hidden rounded-md bg-wash shadow-[0_1px_4px_rgba(0,0,0,0.18)] ring-2 ring-paper transition-[transform,opacity] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] hover:brightness-95"
                  style={{
                    transform: `translateX(${shift}px)`,
                    opacity: open || i < PILE ? 1 : 0,
                    transitionDelay: `${Math.min(i, 12) * (open ? 25 : 12)}ms`,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={galleryImageUrl(img.photos[0].id, 160)}
                    alt=""
                    loading="lazy"
                    // 미리보기 필터면 작은 섬네일에서도 알아보지 못하게 흐린다.
                    className={`size-full object-cover ${img.blur ? "scale-125 blur-[5px]" : ""}`}
                  />
                </button>
              </SwiperSlide>
            );
          })}
        </Swiper>
      </div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "갤러리 접기" : "갤러리 펼치기"}
        className="shrink-0 rounded-full bg-wash px-2 py-0.5 text-[11px] text-muted tabular-nums transition-colors hover:bg-line-soft hover:text-ink"
      >
        {open ? "‹" : `${n} ›`}
      </button>

      <GalleryViewer
        image={current}
        onClose={() => setViewing(null)}
        aside={
          current && (n > 1 || showGalleryLink) && (
            <div className="mt-auto flex flex-col gap-4 border-t border-line-soft pt-4">
              {n > 1 && (
                <div className="flex items-center justify-between text-[13px]">
                  <button
                    onClick={() => setViewing(images[(index - 1 + n) % n].id)}
                    className="text-muted hover:text-ink"
                  >
                    ← 이전
                  </button>
                  <span className="text-[11px] text-muted tabular-nums">
                    {index + 1} / {n}
                  </span>
                  <button onClick={() => setViewing(images[(index + 1) % n].id)} className="text-muted hover:text-ink">
                    다음 →
                  </button>
                </div>
              )}
              {showGalleryLink && (
                <Link href={`/gallery?log=${logId}`} className="label-caps text-[10px] text-muted hover:text-ink">
                  갤러리에서 보기 →
                </Link>
              )}
            </div>
          )
        }
      />
    </div>
  );
}
