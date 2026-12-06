"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";

/** 가로가 세로의 이 배수 이상이면 "가로로 긴 이모지" 로 본다. */
export const WIDE_EMOJI_RATIO = 2;

/**
 * 커스텀 이모지 그림. 보통 비율은 normal(고정 높이)로, 가로로 긴 것은 wide 로 그린다.
 * 가로로 긴 것을 고정 높이에 맞추면 글씨가 너무 작아지므로, wide 는 원본 크기(h/w auto)에 max-height·max-width 상한만 두는 용도.
 * 비율은 그림을 읽은 뒤에야 알 수 있어 처음 한 번은 normal 로 그렸다가 바뀐다.
 */
export function CustomEmojiImg({
  src,
  alt,
  title,
  className,
  normal,
  wide,
  loading,
}: {
  src: string;
  alt: string;
  title?: string;
  className?: string;
  normal: string;
  wide: string;
  loading?: "lazy" | "eager";
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [isWide, setWide] = useState(false);

  function measure(img: HTMLImageElement) {
    if (img.naturalWidth && img.naturalHeight) setWide(img.naturalWidth >= img.naturalHeight * WIDE_EMOJI_RATIO);
  }

  // 하이드레이션 전에 이미 읽힌(캐시된) 그림은 onLoad 가 오지 않으니 직접 잰다.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) measure(img);
  }, [src]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      alt={alt}
      title={title}
      loading={loading}
      onLoad={(e) => measure(e.currentTarget)}
      className={cx(className, isWide ? wide : normal)}
    />
  );
}
