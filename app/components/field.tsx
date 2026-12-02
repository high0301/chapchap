import type { InputHTMLAttributes, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/* 배포용: 입력칸과 라벨은 shadcn/ui(Input, Label) 모양을 따른다. */

/** 입력칸 위의 라벨 */
export function FieldLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("text-sm leading-none font-medium text-foreground", className)}>{children}</span>;
}

/** 입력칸 아래의 보조 설명 */
export function FieldHint({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("mt-1.5 block text-xs text-muted-foreground", className)}>{children}</span>;
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  hint?: ReactNode;
};

/** 라벨 + 입력칸 (+ 보조 설명). className 은 input 에 붙는다. */
export function TextField({ label, hint, className, ...input }: TextFieldProps) {
  return (
    <label className="block">
      <FieldLabel>{label}</FieldLabel>
      <Input className={cn("mt-2", className)} {...input} />
      {hint && <FieldHint>{hint}</FieldHint>}
    </label>
  );
}

/**
 * 폼 오류 문구. reserve 면 비어 있어도 한 줄 높이를 잡아 둬서 오류가 떠도 아래가 밀리지 않는다.
 * 스크린리더가 읽도록 항상 렌더한다.
 */
export function FormError({ children, reserve, className }: { children?: ReactNode; reserve?: boolean; className?: string }) {
  return (
    <p role="alert" aria-live="polite" className={cn("text-sm text-destructive", reserve && "min-h-5", className)}>
      {children}
    </p>
  );
}
