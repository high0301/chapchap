// WORLD 목록 보기 종류. 서버(page)와 화면(views)이 같이 쓴다.
export const VIEWS = [
  { key: "grid", label: "목록" },
  { key: "tier", label: "중요도" },
  { key: "board", label: "연관성" },
] as const;
export type View = (typeof VIEWS)[number]["key"];
