import "server-only";
import { cache } from "react";
import { getViewer } from "./auth";
import { sql } from "./db";
import { currentVersion, newerVersion } from "./update-check";

/** 사이트 관리자: 먼저 가입한 두 사람 (비밀글을 항상 읽는 사람과 같다, lib/secret.ts) */
const isSiteAdmin = cache(async (userId: number) => {
  const admins = await sql<{ id: number }[]>`select id from users order by id limit 2`;
  return admins.some((a) => a.id === userId);
});

export type VersionNotice = { current: string; latest: string | null };

/**
 * 배포용: 관리자에게 띄울 버전 알림. 관리자가 아니면 null.
 * latest 는 새 버전(없거나 확인하지 못하면 null). current 는 업데이트 완료 팝업이 쓴다.
 * 새 버전 확인은 lib/update-check.ts 가 한 시간쯤 캐시한다.
 */
export async function getVersionNotice(): Promise<VersionNotice | null> {
  const viewer = await getViewer();
  if (viewer?.kind !== "member" || !(await isSiteAdmin(viewer.user.id))) return null;
  const newer = await newerVersion();
  return { current: currentVersion, latest: newer?.version ?? null };
}
