// 내보내기: 서버와 클라이언트가 함께 쓰는 타입과 규칙
import type { DiceResult } from "../types";

/** 한 번에 PDF 로 묶을 수 있는 로그 수 */
export const EXPORT_MAX_LOGS = 50;

/** 내보내기 창에 보여 줄 로그 한 건 */
export type ExportPreview = {
  id: number;
  title: string | null;
  logDate: string;
  postCount: number;
  bookmarkCount: number;
  /** 첫 글 몇 개의 앞부분. speaker 가 null 이면 지문 */
  lines: { speaker: string | null; text: string }[];
};

export type ExportOptions = {
  /** 책갈피 표시와 메모를 함께 담는다 */
  bookmarks: boolean;
};

export function exportQuery(ids: number[] | null, options?: ExportOptions) {
  const params = new URLSearchParams();
  if (ids) params.set("ids", ids.join(","));
  if (options) params.set("bookmarks", options.bookmarks ? "1" : "0");
  const q = params.toString().replaceAll("%2C", ",");
  return q ? `?${q}` : "";
}

/** "2d6 3·6 = 9" — 미리보기와 PDF 에서 같은 모양으로 쓴다. */
export function formatDice(dice: DiceResult) {
  const groups = dice.groups.map((g) => {
    const sum = g.rolls.reduce((a, b) => a + b, 0);
    return `${g.rolls.length}d${g.sides} ${g.rolls.join("·")}${g.rolls.length > 1 ? ` = ${sum}` : ""}`;
  });
  return dice.groups.length > 1 ? `${groups.join(" / ")} (합계 ${dice.total})` : groups[0];
}
