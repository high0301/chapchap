import type { LogScriptRef } from "@/lib/types";

/**
 * 스크립트([@키워드] 대답)가 올라가 있는 로그 표시 (목록 카드, 로그 화면 제목 옆). 아이콘은 </> 모양.
 * 올려 보면(hover·포커스) 어떤 스크립트인지 말풍선으로 알려 준다. 화면 읽기 프로그램에는 aria-label 로 같은 내용을 준다.
 * placement: 말풍선을 아이콘 위(top) 또는 아래(bottom, 화면 맨 위 머리줄)에 띄운다.
 *   card: 배포용 목록 카드. 카드가 넘치는 부분을 잘라내므로(overflow-hidden) 아이콘이 아니라
 *   가장 가까운 relative 조상(카드 아래 줄)의 폭에 맞춰 그 위에 띄우고, 길면 줄을 바꾼다.
 * hint: 말풍선 둘째 줄 (로그 화면에서는 사용법 핸드아웃 안내)
 */
export function ScriptMark({
  script,
  placement = "top",
  hint,
  className = "",
}: {
  script: LogScriptRef;
  placement?: "top" | "bottom" | "card";
  hint?: string;
  className?: string;
}) {
  const text = `스크립트 「${script.name}」 · 키워드 ${script.entries}개`;
  return (
    <span
      tabIndex={hint ? 0 : undefined}
      className={`group/script ${placement === "card" ? "" : "relative"} inline-flex shrink-0 items-center outline-none ${className}`}
      aria-label={hint ? `${text}. ${hint}` : text}
    >
      {/* </> 모양 (코드처럼 짜 둔 스크립트) */}
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 4.5 1.75 8 5 11.5" />
        <path d="M11 4.5 14.25 8 11 11.5" />
        <path d="M9.25 3 6.75 13" />
      </svg>
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-40 border border-line bg-paper px-2 py-1 text-left text-[11px] font-normal tracking-normal text-ink normal-case opacity-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-opacity group-hover/script:opacity-100 group-focus-visible:opacity-100 group-focus-visible/script:opacity-100 ${
          placement === "top"
            ? "bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap"
            : placement === "card"
              ? "inset-x-0 bottom-full mb-1.5 break-keep"
              : // 머리줄: 아이콘 왼쪽에 맞춰 아래로 펼치고, 좁은 화면에서는 줄을 바꾼다
              "top-full -left-2 mt-2 w-max max-w-[min(18rem,calc(100vw-2.5rem))]"
        }`}
      >
        {text}
        {hint && <span className="block text-muted">{hint}</span>}
      </span>
    </span>
  );
}
