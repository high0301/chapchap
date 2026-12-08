import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
  배포용: 모양은 shadcn/ui Button(components/ui/button.tsx)을 따른다.
  앱 곳곳에서 쓰는 이름(variant·size)은 그대로 두고 shadcn 의 것으로 옮겨 준다.
*/

/**
 * outline: 테두리 (기본) · subtle: 옅은 테두리 (취소 등 보조 동작)
 * solid: 채운 버튼 (주 동작) · danger: 붉은 바탕 (삭제)
 */
export type ButtonVariant = "outline" | "subtle" | "solid" | "danger";
/** sm: 32px · md: 36px · lg: 40px */
export type ButtonSize = "sm" | "md" | "lg";

type Style = { variant?: ButtonVariant; size?: ButtonSize; className?: string };

const VARIANTS = {
  // 배포용: 테두리 없이 옅은 그림자, 올리면 옅은 면
  outline: { variant: "outline", extra: "border-transparent bg-paper shadow-sm hover:bg-wash" },
  subtle: { variant: "ghost", extra: "text-muted-foreground hover:text-foreground" },
  solid: { variant: "default", extra: "" },
  danger: { variant: "destructive", extra: "text-primary-foreground" },
} as const;

const SIZES = { sm: "sm", md: "default", lg: "lg" } as const;

export function buttonClass({ variant = "outline", size = "lg", className }: Style = {}) {
  const v = VARIANTS[variant];
  // 올리는 중처럼 기다리는 버튼(aria-busy)은 흐리게 하지 않는다. 안의 스피너가 잘 보여야 한다.
  return cn(
    buttonVariants({ variant: v.variant, size: SIZES[size] }),
    "rounded-[var(--theme-radius-btn)] aria-busy:disabled:opacity-100",
    v.extra,
    // 테마 세부 편집(lib/theme-components.ts)이 종류·크기별로 고르는 이름
    `theme-btn-${variant} theme-btn-${size}`,
    className,
  );
}

export function Button({ variant, size, className, type = "button", ...props }: Style & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} data-slot="button" className={buttonClass({ variant, size, className })} {...props} />;
}

/** 버튼 모양의 링크 */
export function ButtonLink({ variant, size, className, ...props }: Style & ComponentProps<typeof Link>) {
  return <Link className={buttonClass({ variant, size, className })} {...props} />;
}
