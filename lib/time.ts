// 서버/클라이언트 렌더 결과가 같도록 시간대를 고정한다.
const TZ = "Asia/Seoul";

const dateFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const fullFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "2026-10-31" -> "2026.10.31" */
export function formatLogDate(isoDate: string) {
  return isoDate.replaceAll("-", ".");
}

export function formatTime(iso: string) {
  return timeFmt.format(new Date(iso));
}

export function formatDateTime(iso: string) {
  return fullFmt.format(new Date(iso));
}

/** "10.31 14:05" */
export function formatShort(iso: string) {
  const parts = Object.fromEntries(fullFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
}

/** "2026.10.31" (서울 기준 날짜) */
export function dayKey(iso: string) {
  const parts = Object.fromEntries(dateFmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.year}.${parts.month}.${parts.day}`;
}

export function todayInSeoul() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  return parts; // YYYY-MM-DD
}

/** 그 날(YYYY-MM-DD)을 1일째로 셀 때 오늘(서울 기준)이 며칠째인지 */
export function dayCountSince(isoDate: string) {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.floor((toUtc(todayInSeoul()) - toUtc(isoDate)) / 86_400_000) + 1;
}
