import type { BgmTrack } from "./bgm-shared";

/**
 * 지금 화면의 BGM (로그 방·프로필 화면). 화면이 <PageBgm> 으로 올려 두면 오른쪽 위 플레이어가
 * 사이트 전체 BGM 대신 이 목록을 틀고, 화면을 벗어나 내려가면 전체 BGM 으로 돌아간다.
 */
export type PageBgmList = {
  /** 화면 구분 (예: log:12). 화면이 바뀌면 달라진다. */
  key: string;
  /** 플레이어에 보이는 이름 (예: Log BGM) */
  label: string;
  tracks: BgmTrack[];
};

let current: PageBgmList | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const sameTracks = (a: BgmTrack[], b: BgmTrack[]) =>
  a.length === b.length && a.every((t, i) => t.id === b[i].id && t.version === b[i].version && t.title === b[i].title);

export function setPageBgm(next: PageBgmList) {
  if (current && current.key === next.key && current.label === next.label && sameTracks(current.tracks, next.tracks)) return;
  current = next;
  emit();
}

/** 내 화면 것일 때만 내린다 (새 화면이 먼저 올렸으면 그대로 둔다) */
export function clearPageBgm(key: string) {
  if (current?.key !== key) return;
  current = null;
  emit();
}

export const getPageBgm = () => current;
export const getServerPageBgm = () => null;

export function subscribePageBgm(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
