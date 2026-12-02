"use client";

import { Fragment, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * cacheComponents 에서는 떠난 페이지를 <Activity hidden> 으로 보관했다가 다시 보여 준다.
 * 그래서 서버에서 받은 값으로 시작하는 state(useState(initial…), 폼 defaultValue 등)가
 * 다시 들어와도 옛 값 그대로 남는다. 링크로 새로 들어오면 bfcacheId 가 바뀌므로 그때 다시 마운트하고,
 * 뒤로/앞으로 가기에서는 그대로 둔다.
 */
export function ResetOnNavigate({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
