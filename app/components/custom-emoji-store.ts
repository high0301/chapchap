"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { CustomEmoji } from "@/lib/types";

// 화면 전체가 같이 쓰는 커스텀 이모지 목록. 사이트 틀(layout)이 서버에서 받은 목록을 넣어 주고,
// 틀 밖(투두)이나 목록이 바뀌었을 수 있을 때는 /api/emojis 에서 다시 받는다.

let list: CustomEmoji[] | null = null;
const EMPTY = new Map<string, CustomEmoji>();
let byName = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: CustomEmoji[]) {
  list = next;
  byName = new Map(next.map((e) => [e.name, e]));
  listeners.forEach((l) => l());
}

/** 서버에서 새로 받는다. 이미 받는 중이면 그것을 기다린다. */
export function reloadCustomEmojis() {
  loading ??= fetch("/api/emojis")
    .then((r) => (r.ok ? (r.json() as Promise<CustomEmoji[]>) : Promise.reject(new Error("load failed"))))
    .then(set)
    .finally(() => (loading = null));
  return loading;
}

const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** 목록(아직 없으면 null). 처음 쓸 때 아직 없으면 받아 온다. */
export function useCustomEmojis() {
  const value = useSyncExternalStore(subscribe, () => list, () => null);
  useEffect(() => {
    if (!list) reloadCustomEmojis().catch(() => {});
  }, []);
  return value;
}

/** 이름 → 이모지 */
export function useCustomEmojiMap() {
  useCustomEmojis();
  return useSyncExternalStore(subscribe, () => byName, () => EMPTY);
}

/** 사이트 틀에서 서버가 준 목록을 넣는다. 목록이 바뀌어 틀이 다시 그려지면 새로 넣는다. */
export function CustomEmojiSeed({ emojis }: { emojis: CustomEmoji[] }) {
  useEffect(() => set(emojis), [emojis]);
  return null;
}
