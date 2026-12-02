import "server-only";
import { cacheLife } from "next/cache";
import pkg from "@/package.json";

/**
 * 새 버전을 확인할 공개 저장소 (owner/name). 비워 두면 확인하지 않는다.
 * release 워크플로가 이 저장소의 main 으로 푸시하고, 릴리즈할 때 package.json 의 version 을 올린다.
 */
const UPSTREAM_REPO = "high0301/chapchap";

export const currentVersion: string = pkg.version;

/** 공개 저장소 main 의 package.json 버전. 한 시간쯤 캐시한다. */
async function fetchLatestVersion(repo: string): Promise<string> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/main/package.json`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`latest version: ${res.status}`);
  const { version } = (await res.json()) as { version?: unknown };
  if (typeof version !== "string") throw new Error("latest version: no version");
  return version;
}

/** "1.2.10" > "1.2.9" 처럼 점으로 나눈 숫자를 차례로 비교한다. */
function isNewer(a: string, b: string) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/** 지금보다 새 버전이 나와 있으면 그 버전, 아니면(또는 확인 못 하면) null. 실패는 캐시하지 않는다. */
export async function newerVersion(): Promise<{ version: string; url: string } | null> {
  if (!UPSTREAM_REPO) return null;
  try {
    const latest = await fetchLatestVersion(UPSTREAM_REPO);
    return isNewer(latest, currentVersion) ? { version: latest, url: `https://github.com/${UPSTREAM_REPO}` } : null;
  } catch {
    return null;
  }
}
