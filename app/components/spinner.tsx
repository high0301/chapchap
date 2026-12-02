import { LoaderCircle } from "lucide-react";
import { cx } from "@/lib/cx";

/** 올리는 중·저장 중처럼 기다려야 할 때 도는 표시 */
export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden className={cx("size-3.5 shrink-0 animate-spin", className)} />;
}
