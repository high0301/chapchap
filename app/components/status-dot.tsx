import { cx } from "@/lib/cx";

/** 작은 상태 점. on: 채움 · off: 빈 원 · pending: 깜빡임 · error: 붉은 채움 */
export function StatusDot({ state, className }: { state: "on" | "off" | "pending" | "error"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "inline-block size-1.5 shrink-0 rounded-full border",
        state === "error" ? "border-danger bg-danger" : "border-ink",
        state === "on" && "bg-ink",
        state === "pending" && "animate-pulse",
        className,
      )}
    />
  );
}
