// 아카이브 게시물·로그 글에 거는 링크: 받은 값을 고르고 검사한다. 서버와 폼이 같이 쓴다.
import { BOARD_LINK_LABEL_MAX, BOARD_LINK_URL_MAX, BOARD_LINKS_MAX, type BoardLink } from "./types";
import { safeUrl } from "./world-fields";

/** 링크 하나에 보일 글자. 이름이 없으면 주소에서 https:// 를 뗀 것 */
export function linkText(link: BoardLink) {
  return link.label || link.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** 폼의 links(JSON 글자) 를 검사한다. */
export function readBoardLinks(raw: unknown, max = BOARD_LINKS_MAX): { links: BoardLink[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof raw === "string" ? raw : "[]");
  } catch {
    parsed = [];
  }
  return readLinks(parsed, max);
}

/**
 * 링크 목록을 검사한다. 주소가 빈 줄은 버리고, 이름만 있고 주소가 없으면 알려 준다.
 * 주소에 https:// 를 빠뜨렸으면 붙여 준다 ("x.com/..." 처럼 붙여 넣는 일이 많다).
 */
export function readLinks(parsed: unknown, max = BOARD_LINKS_MAX): { links: BoardLink[] } | { error: string } {
  const links: BoardLink[] = [];
  for (const item of Array.isArray(parsed) ? parsed : []) {
    if (!item || typeof item !== "object") continue;
    const { label, url } = item as Record<string, unknown>;
    const l = typeof label === "string" ? label.replace(/\s+/g, " ").trim() : "";
    const u = typeof url === "string" ? url.trim() : "";
    if (!u) {
      if (l) return { error: `링크 "${l}" 에 주소를 넣어 주세요.` };
      continue;
    }
    if (l.length > BOARD_LINK_LABEL_MAX) return { error: `링크 이름은 ${BOARD_LINK_LABEL_MAX}자까지 쓸 수 있습니다.` };
    if (u.length > BOARD_LINK_URL_MAX) return { error: "링크 주소가 너무 깁니다." };
    const safe = safeUrl(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`);
    if (!safe) return { error: "링크에는 http:// 나 https:// 로 시작하는 주소를 넣어 주세요." };
    links.push({ label: l, url: safe });
  }
  if (links.length > max) return { error: `링크는 ${max}개까지 걸 수 있습니다.` };
  return { links };
}
