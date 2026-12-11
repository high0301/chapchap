import Link from "next/link";
import { pageNumbers } from "@/lib/gallery-paging";

/**
 * 쪽 번호 줄. 이전·다음과 번호(가운데는 … 로 줄임), 아래에 "몇–몇 / 전체".
 * href 를 주면 링크로(주소에 쪽 번호를 싣는 서버 목록), onGo 를 주면 버튼으로(화면 안에서만 넘기는 목록) 그린다.
 */
export function Pager({
  page,
  pages,
  total,
  size,
  label,
  href,
  onGo,
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  /** nav 의 이름 (예: "갤러리 쪽") */
  label: string;
  href?: (page: number) => string;
  onGo?: (page: number) => void;
}) {
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  // 배포용: 둥근 알약 버튼
  const btn = "flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 transition-colors";
  const go = (p: number, className: string, children: React.ReactNode, aria: Record<string, string | undefined>) => {
    const disabled = p < 1 || p > pages;
    if (href)
      return disabled ? (
        <span className={`${className} opacity-30`} {...aria}>
          {children}
        </span>
      ) : (
        <Link href={href(p)} scroll={false} className={className} {...aria}>
          {children}
        </Link>
      );
    return (
      <button type="button" onClick={() => onGo?.(p)} disabled={disabled} className={`${className} disabled:opacity-30`} {...aria}>
        {children}
      </button>
    );
  };
  return (
    <nav aria-label={label} className="mt-8 flex flex-col items-center gap-2 text-[12px]">
      <div className="flex flex-wrap items-center justify-center gap-1">
        {go(page - 1, `${btn} text-muted ${page > 1 ? "hover:bg-wash hover:text-ink" : ""}`, "‹", { "aria-label": "이전 쪽" })}
        {pageNumbers(page, pages).map((p, i) =>
          p === "…" ? (
            <span key={`gap${i}`} className="px-1 text-muted">
              …
            </span>
          ) : (
            <span key={p} className="contents">
              {go(
                p,
                `${btn} tabular-nums ${p === page ? "bg-ink text-paper" : "hover:bg-wash"}`,
                p,
                { "aria-current": p === page ? "page" : undefined },
              )}
            </span>
          ),
        )}
        {go(page + 1, `${btn} text-muted ${page < pages ? "hover:bg-wash hover:text-ink" : ""}`, "›", { "aria-label": "다음 쪽" })}
      </div>
      <span className="text-[11px] text-muted tabular-nums">
        {from}–{to} / {total}
      </span>
    </nav>
  );
}
