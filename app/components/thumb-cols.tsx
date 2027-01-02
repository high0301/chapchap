"use client";

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { getThumbCols, setThumbCols, subscribeThumbCols, type ThumbColsState } from "@/lib/thumb-cols";

/** 지금 고른 열 수. 버튼에서 바꾸면 목록도 바로 따라온다 */
export function useThumbCols({ board, layout, initial }: ThumbColsState) {
  return useSyncExternalStore(
    subscribeThumbCols,
    () => getThumbCols(board, layout),
    () => initial,
  );
}

/** 섬네일 리스트 화면 오른쪽 위의 1열 / 여러 열 전환 버튼. 그림은 누르면 바뀔 모양이다 */
export function ThumbColsButton({ state }: { state: ThumbColsState }) {
  const cols = useThumbCols(state);
  // 월드의 중요도·연관성 보기에는 섬네일 리스트가 없다 (두 보기는 세계를 골랐을 때만 쓴다)
  const params = useSearchParams();
  if (params.get("realm") && params.get("view")) return null;
  const next = cols === 2 ? 1 : 2;
  // 세로타입의 여러 열은 화면 너비에 따라 3열이나 2열이다
  const label = next === 1 ? "1열로 보기" : state.layout === "card" ? "여러 열로 보기" : "2열로 보기";
  return (
    <button
      type="button"
      onClick={() => setThumbCols(state.board, next)}
      aria-label={label}
      title={label}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
        {next === 2 ? (
          <path d="M2 2.5h4.5v4.5H2zM9.5 2.5H14v4.5H9.5zM2 9.5h4.5V14H2zM9.5 9.5H14V14H9.5z" />
        ) : (
          <path d="M2 2.5h4.5v4.5H2zM2 9.5h4.5V14H2zM9 4.75h5M9 11.75h5" />
        )}
      </svg>
    </button>
  );
}
