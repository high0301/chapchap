/** BGM 플레이어의 음량·반복·접힘 상태 (이 브라우저에만 저장) */

export type BgmPrefs = { volume: number; repeat: "all" | "one"; minimized: boolean };

const KEY = "hte:bgm";
const DEFAULT: BgmPrefs = { volume: 40, repeat: "all", minimized: false };
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: BgmPrefs } = { raw: null, value: DEFAULT };

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** useSyncExternalStore 용: 저장값이 같으면 같은 객체를 돌려준다 */
export function getBgmPrefs(): BgmPrefs {
  const raw = read();
  if (raw === cache.raw) return cache.value;
  let value = DEFAULT;
  try {
    const p = raw ? JSON.parse(raw) : {};
    value = {
      volume: Number.isFinite(p.volume) ? Math.min(100, Math.max(0, Math.round(p.volume))) : DEFAULT.volume,
      repeat: p.repeat === "one" ? "one" : "all",
      minimized: p.minimized === true,
    };
  } catch {}
  cache = { raw, value };
  return value;
}

export const getServerBgmPrefs = () => DEFAULT;

export function setBgmPrefs(patch: Partial<BgmPrefs>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...getBgmPrefs(), ...patch }));
  } catch {}
  listeners.forEach((l) => l());
}

export function subscribeBgmPrefs(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
