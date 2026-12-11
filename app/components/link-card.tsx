/** 링크 하나를 카드로: 이름(없으면 주소의 호스트)과 주소, 새 탭에서 연다. 월드 링크 필드·로그 글 링크가 같이 쓴다. */
export function LinkCard({ url, label }: { url: string; label: string }) {
  let host = url;
  try {
    host = new URL(url).host;
  } catch {}
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group box-soft box-soft-hover flex items-center gap-3 px-3 py-2.5"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm group-hover:underline group-hover:underline-offset-4">{label || host}</span>
        <span className="block truncate text-[11px] text-muted">{label ? host : url}</span>
      </span>
      <span aria-hidden className="shrink-0 text-muted group-hover:text-ink">
        ↗
      </span>
    </a>
  );
}
