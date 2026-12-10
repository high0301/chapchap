"use client";

import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  value: string;
  onChange: (value: string) => void;
  maxHeight?: string;
};

/** 내용에 맞춰 높이가 늘어나는 textarea. Enter 는 기본으로 줄바꿈이다(onKeyDown 으로 바꿀 수 있다). */
export function AutoTextarea({ value, onChange, maxHeight = "45vh", className = "", style, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={3}
      className={`thin-scroll block resize-none bg-transparent focus:outline-none ${className}`}
      style={{ maxHeight, ...style }}
      {...rest}
    />
  );
}
