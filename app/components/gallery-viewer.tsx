"use client";

import { useState, type ReactNode } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Keyboard, Mousewheel } from "swiper/modules";
import "swiper/css";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { galleryImageUrl, type GalleryThumb } from "@/lib/types";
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
              <a
                href={galleryImageUrl(current.id)}
                target="_blank"
                rel="noopener"
                className="label-caps text-[10px] text-muted hover:text-ink"
              >
                원본 보기 ↗
              </a>
              {aside}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
