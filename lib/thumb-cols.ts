/*
  섬네일 리스트를 1열 / 여러 열로 보기. 게시판마다 따로, 이 브라우저에만 기억한다.
  서버가 처음부터 고른 열로 그리도록(새로고침 때 1열이 잠깐 보이지 않게) localStorage 대신 쿠키에 둔다.
*/
/** 1: 한 열 / 2: 여러 열 (가로타입 2열, 세로타입 3열) */
export type ThumbCols = 1 | 2;
/** 어느 게시판의 목록인지 (게시판 id) */
export type ThumbBoard = number;
/** row: 가로타입 / card: 세로타입 */
export type ThumbLayout = "row" | "card";
/** 목록과 버튼이 함께 받는 값. initial 은 서버가 쿠키에서 읽은 열 */
export type ThumbColsState = { board: ThumbBoard; layout: ThumbLayout; initial: ThumbCols };

export const thumbColsCookie = (board: ThumbBoard) => `thumb-cols-${board}`;
/** 고른 적이 없으면 가로타입은 1열, 세로타입은 여러 열 */
export const parseThumbCols = (v: string | undefined, layout: ThumbLayout): ThumbCols =>
  v === "1" ? 1 : v === "2" ? 2 : layout === "card" ? 2 : 1;

const listeners = new Set<() => void>();

export function getThumbCols(board: ThumbBoard, layout: ThumbLayout): ThumbCols {
  const head = `${thumbColsCookie(board)}=`;
  return parseThumbCols(document.cookie.split("; ").find((c) => c.startsWith(head))?.slice(head.length), layout);
}

export function setThumbCols(board: ThumbBoard, cols: ThumbCols) {
  document.cookie = `${thumbColsCookie(board)}=${cols}; path=/; max-age=31536000; samesite=lax`;
  listeners.forEach((l) => l());
}

/** useSyncExternalStore 용 */
export function subscribeThumbCols(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
