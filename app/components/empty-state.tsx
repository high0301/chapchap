import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** 목록이 비었을 때의 가운데 안내 문구. compact 는 목록 안에 들어갈 때. */
export function EmptyState({ children, compact, className }: { children: ReactNode; compact?: boolean; className?: string }) {
  return (
    <p className={cx("text-center text-sm text-muted", compact ? "py-10" : "py-24", className)}>{children}</p>
  );
}
