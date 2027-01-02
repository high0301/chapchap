// 마스토돈 "내 아카이브 내려받기" 파일(outbox.json, actor.json)을 읽어 아카이브 원문 글로 바꾼다.
// 파일에는 내 툿만 들어 있다(상대 툿은 없다). 팔로워 공개·개인 멘션도 섞여 있으므로 공개 범위를 함께 읽어 고를 수 있게 한다.
import { exportHeader } from "./mastodon-parse";

export type Toot = {
  id: string;
  name: string;
  acct: string;
  /** 올린 시각 (ms) */
  at: number;
  /** YYYY-MM-DD (서울) */
  day: string;
  text: string;
  /** 팔로워 공개·개인 멘션 */
  restricted: boolean;
};

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

/** 붙여 넣은 글이 outbox.json 내용으로 보이는지 */
export const looksLikeOutbox = (raw: string) => /^\s*\{/.test(raw) && raw.includes('"orderedItems"');

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", amp: "&" };

/** 툿 본문 HTML → 글자. 태그는 모두 걷어 내고 줄바꿈만 남긴다. */
export function tootText(html: string) {
  return html
    .replace(/\r?\n/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|blockquote|pre|ul|ol|h\d)>\s*/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, dec, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all;
      const code = hex ? parseInt(hex, 16) : Number(dec);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .trim();
}

const isPublic = (v: unknown) => list(v).some((a) => /(?:^as:|#|^)Public$/.test(str(a)));

const MEDIA = [
  [/^image\//, "이미지"],
  [/^video\//, "동영상"],
  [/^audio\//, "소리"],
] as const;

function noteText(note: Json) {
  const parts: string[] = [];
  if (str(note.summary)) parts.push(`[CW: ${str(note.summary)}]`);
  const body = tootText(str(note.content));
  if (body) parts.push(body);
  const options = [...list(note.oneOf), ...list(note.anyOf)].filter(isObject).map((o) => `○ ${str(o.name)}`);
  if (options.length) parts.push(options.join("\n"));
  for (const a of list(note.attachment).filter(isObject)) {
    const kind = MEDIA.find(([re]) => re.test(str(a.mediaType)))?.[1] ?? "첨부";
    const alt = str(a.name).replace(/\s+/g, " ").trim();
    parts.push(alt ? `[${kind}: ${alt}]` : `[${kind}]`);
  }
  return parts.join("\n");
}

// 한국은 서머타임이 없어 9시간만 더하면 된다 (lib/time.ts 와 같은 시간대)
const seoul = (at: number) => new Date(at + 9 * 3600_000);

/** outbox.json 을 읽는다. 부스트는 남의 글 주소만 들어 있어 뺀다. 못 읽으면 null */
export function readOutbox(outbox: string, actor?: string): Toot[] | null {
  let data: unknown;
  let me: unknown;
  try {
    data = JSON.parse(outbox);
    me = actor ? JSON.parse(actor) : null;
  } catch {
    return null;
  }
  if (!isObject(data) || !Array.isArray(data.orderedItems)) return null;

  const toots: Toot[] = [];
  for (const item of data.orderedItems) {
    if (!isObject(item) || item.type !== "Create" || !isObject(item.object)) continue;
    const note = item.object;
    const at = Date.parse(str(note.published) || str(item.published));
    const text = noteText(note);
    if (!Number.isFinite(at) || !text) continue;
    // 아이디: 글 주소 https://서버/@아이디/123 → 없으면 계정 주소 https://서버/users/아이디
    const m =
      /^https?:\/\/([^/]+)\/@([^/@]+)/.exec(str(note.url)) ?? /^https?:\/\/([^/]+)\/users\/([^/]+)/.exec(str(note.attributedTo) || str(item.actor));
    const user = (isObject(me) && str(me.preferredUsername)) || m?.[2] || "me";
    toots.push({
      id: str(note.id) || `${user}-${at}`,
      name: (isObject(me) && str(me.name).replace(/\s+/g, " ").trim()) || user,
      acct: `${user}@${m?.[1] ?? "mastodon"}`,
      at,
      day: seoul(at).toISOString().slice(0, 10),
      text,
      restricted: !isPublic(note.to) && !isPublic(note.cc),
    });
  }
  return toots;
}

/** 두 묶음을 합쳐 시간순으로. 같은 파일을 또 읽어도 겹치지 않는다. */
export function mergeToots(a: Toot[], b: Toot[]): Toot[] {
  return [...new Map([...a, ...b].map((t) => [t.id, t])).values()].sort((x, y) => x.at - y.at);
}

/** 아카이브 원문으로 저장할 글. mastodon-parse.ts 가 다시 읽는다. */
export function tootsToRaw(toots: Toot[]): string {
  return toots
    .map((t) => {
      const d = seoul(t.at);
      const h = d.getUTCHours();
      const day = `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
      const time = `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
      return `${exportHeader(t.name, t.acct, day, time)}\n${t.text}`;
    })
    .join("\n\n");
}
