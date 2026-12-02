import type { ReactNode } from "react";
import { getViewer } from "@/lib/auth";

/**
 * 회원에게만 보이는 부분 (글쓰기 버튼 등). 방문자(읽기 전용)에게는 visitor 를 대신 보여 준다.
 * 요청 시점에 읽으므로 <Suspense> 안에 둔다.
 */
export async function MemberOnly({ children, visitor = null }: { children: ReactNode; visitor?: ReactNode }) {
  const viewer = await getViewer();
  return viewer?.kind === "visitor" ? visitor : children;
}
