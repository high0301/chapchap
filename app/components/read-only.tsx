"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * 방문자(읽기 전용)로 보고 있는지. 페이지가 서버에서 requireViewer 로 알아낸 값을 이 Provider 로 내려 주고,
 * 안쪽 화면은 useReadOnly() 로 글쓰기·수정·삭제 버튼을 숨긴다. (이모지 반응은 방문자도 단다)
 * 서버 쪽 쓰기 동작은 requireUser 로 따로 막혀 있으므로, 이 값은 화면을 가리는 용도다.
 */
const ReadOnlyContext = createContext(false);

export function ReadOnlyProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <ReadOnlyContext value={value}>{children}</ReadOnlyContext>;
}

export function useReadOnly() {
  return useContext(ReadOnlyContext);
}
