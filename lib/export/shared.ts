// 내보내기: 서버와 클라이언트가 함께 쓰는 타입과 규칙
import type { DiceResult, PostScript } from "../types";

/** 한 번에 PDF 로 묶을 수 있는 글 수 */
export const EXPORT_MAX = 50;

/** 무엇을 내보내는지: LOG 의 로그, 아카이브(board)의 글 */
export type ExportKind = "log" | "board";

/** 함께 담을지 고르는 것들. 종류마다 쓰는 것만 쓴다. */
export type ExportOptions = {
  /** LOG: 책갈피 표시와 메모 */
  bookmarks?: boolean;
  /** LOG: 공개한 핸드아웃 (그림과 설명) */
  handouts?: boolean;
  /** 아카이브: 대화에 핀으로 붙인 메모와 그 댓글 */
  memos?: boolean;
  /** 아카이브: 글 아래 댓글 */
  comments?: boolean;
};
export type ExportOptionKey = keyof ExportOptions;

/** 종류마다 창에 쓰는 말과 고를 수 있는 것들. 고를 것은 모두 기본으로 켜 둔다. */
export const EXPORT_KINDS: Record<
  ExportKind,
  { noun: string; pick: string; one: string; options: { key: ExportOptionKey; label: string; hint: string }[] }
> = {
  log: {
    noun: "로그",
    pick: "내보낼 로그를 고르세요. 고른 로그는 날짜순으로 한 파일에 담깁니다. 탭으로 나뉜 로그가 있으면 탭마다 PDF 를 따로 만들어 ZIP 파일 하나로 받습니다.",
    one: "이 로그의 글 전체를 PDF 파일로 저장합니다. 탭으로 나뉘어 있으면 탭마다 PDF 를 따로 만들어 ZIP 파일로 받습니다.",
    options: [
      { key: "bookmarks", label: "책갈피와 메모 포함", hint: "로그 첫머리에 목록, 각 글 아래에 메모가 붙습니다." },
      {
        key: "handouts",
        label: "핸드아웃 포함",
        hint: "공개한 핸드아웃의 그림과 설명이 로그 끝에 붙습니다. 탭으로 나뉜 로그는 핸드아웃 PDF 가 따로 생깁니다.",
      },
    ],
  },
  board: {
    noun: "글",
    pick: "내보낼 글을 고르세요. 글마다 PDF 파일을 따로 만들고, 여러 개면 ZIP 파일 하나로 묶어 받습니다.",
    one: "이 글의 대화 전체를 PDF 파일로 저장합니다.",
    options: [
      { key: "memos", label: "메모 포함", hint: "메모가 달린 줄 아래에 메모와 메모 댓글이 붙습니다." },
      { key: "comments", label: "댓글 포함", hint: "글 끝에 댓글이 붙습니다." },
    ],
  },
};

/** 내보내기 창에 보여 줄 글 한 건 */
export type ExportPreview = {
  id: number;
  title: string | null;
  /** 표시용 날짜 ("2026.10.31") */
  date: string;
  /** 오른쪽 위에 붙는 짧은 정보 ("책갈피 2 · 30 posts") */
  meta: string;
  /** 첫 글 몇 개의 앞부분. speaker 가 null 이면 지문 */
  lines: { speaker: string | null; text: string }[];
};

export function parseExportKind(raw: string | null): ExportKind {
  return raw === "board" ? "board" : "log";
}

export function exportQuery(kind: ExportKind, ids: number[] | null, options?: ExportOptions) {
  const params = new URLSearchParams();
  if (kind !== "log") params.set("kind", kind);
  if (ids) params.set("ids", ids.join(","));
  if (options) {
    for (const { key } of EXPORT_KINDS[kind].options) params.set(key, options[key] ? "1" : "0");
  }
  const q = params.toString().replaceAll("%2C", ",");
  return q ? `?${q}` : "";
}

/** 주소의 옵션 값. 빠졌으면 켠 것으로 본다. */
export function readExportOptions(kind: ExportKind, params: URLSearchParams): ExportOptions {
  return Object.fromEntries(EXPORT_KINDS[kind].options.map(({ key }) => [key, params.get(key) !== "0"]));
}

/** "2d6 3·6 = 9" — 미리보기와 PDF 에서 같은 모양으로 쓴다. */
export function formatDice(dice: DiceResult) {
  const groups = dice.groups.map((g) => {
    const sum = g.rolls.reduce((a, b) => a + b, 0);
    return `${g.rolls.length}d${g.sides} ${g.rolls.join("·")}${g.rolls.length > 1 ? ` = ${sum}` : ""}`;
  });
  return dice.groups.length > 1 ? `${groups.join(" / ")} (합계 ${dice.total})` : groups[0];
}

/** 대답들만 이어서: "…누구지? / 비가 올 것 같군." */
export const scriptText = (script: PostScript) => script.replies.map((r) => r.text).join(" / ");

/** "「문지기」 …누구지? (핸드아웃 공개: 낡은 지도)" — 스크립트 대답을 한 줄로 */
export function formatScript(script: PostScript) {
  const opened = script.revealed.length ? ` (핸드아웃 공개: ${script.revealed.join(", ")})` : "";
  return `「${script.name}」 ${scriptText(script)}${opened}`;
}
