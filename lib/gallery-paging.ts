/**
 * 갤러리 보기 방식: 끝없이 내려 보는 스크롤(기본) / 20개씩 넘겨 보는 페이징.
 * 브라우저에만 기억하고(localStorage), 다른 탭에서 바꿔도 따라간다.
 */

export const GALLERY_PAGE_SIZE = 20;
/** 문서·아카이브 목록은 10개씩 쪽으로 나눈다 */
export const LIST_PAGE_SIZE = 10;

export type GalleryViewMode = "scroll" | "paged";

const STORAGE_KEY = "gallery-view-mode";
const listeners = new Set<() => void>();

export function getGalleryViewMode(): GalleryViewMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "paged" ? "paged" : "scroll";
  } catch {
    return "scroll";
  }
}

export function setGalleryViewMode(mode: GalleryViewMode) {
  try {
    if (mode === "paged") localStorage.setItem(STORAGE_KEY, "paged");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
  listeners.forEach((l) => l());
}

/** useSyncExternalStore 용 */
export function subscribeGalleryViewMode(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function pageCount(total: number, size = GALLERY_PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size));
}

/** 1부터 세는 쪽 번호를 범위 안으로 맞춘다 */
export function clampPage(page: number, total: number, size = GALLERY_PAGE_SIZE) {
  return Math.min(Math.max(1, page), pageCount(total, size));
}

/** 그 쪽에 들어갈 항목만 잘라 준다 */
export function pageSlice<T>(items: T[], page: number, size = GALLERY_PAGE_SIZE) {
  const p = clampPage(page, items.length, size);
  return items.slice((p - 1) * size, p * size);
}

/**
 * 쪽 번호 줄. 처음·끝·지금 쪽 양옆만 보이고 나머지는 "…" 로 줄인다.
 * 예) 지금 6 / 전체 12 → [1, "…", 5, 6, 7, "…", 12]
 */
export function pageNumbers(current: number, total: number, around = 1): (number | "…")[] {
  const out: (number | "…")[] = [];
  for (let p = 1; p <= total; p++) {
    if (p === 1 || p === total || Math.abs(p - current) <= around) out.push(p);
    // 하나만 빠지는 자리는 "…" 대신 그 번호를 그대로 보인다
    else if (Math.abs(p - current) === around + 1 && (p === 2 || p === total - 1)) out.push(p);
    else if (out[out.length - 1] !== "…") out.push("…");
  }
  return out;
}

// ---------- 올리기 칸 접기 (이 브라우저에 기억한다) ----------

/** 올리기 칸을 접어 둔 상태를 화면마다 따로 기억한다 (갤러리·문서). useSyncExternalStore 와 함께 쓴다. */
function foldStore(key: string) {
  const listeners = new Set<() => void>();
  return {
    get() {
      try {
        return localStorage.getItem(key) === "1";
      } catch {
        return false;
      }
    },
    set(folded: boolean) {
      try {
        if (folded) localStorage.setItem(key, "1");
        else localStorage.removeItem(key);
      } catch {}
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      const onStorage = (e: StorageEvent) => e.key === key && listener();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
  };
}

const galleryFold = foldStore("gallery-upload-folded");
export const getUploadFolded = galleryFold.get;
export const setUploadFolded = galleryFold.set;
export const subscribeUploadFolded = galleryFold.subscribe;

export const documentUploadFold = foldStore("documents-upload-folded");
