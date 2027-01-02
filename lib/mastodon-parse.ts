// 마스토돈 웹 화면에서 드래그해 복사한 툿을 메시지 목록으로 바꾼다. (chat-parse.ts 가 부른다)
// 머리줄 순서가 서버 버전마다 다르다. 사이사이 빈 줄이 끼기도 한다.
//   4.3 쯤:     5분 전 / 이름 / @아이디 / 본문
//   4.6 쯤:     이름 / @아이디 / 5분 전 / 본문
//   5.0 부터:   이름 / • / 2026년 12월 3일상세 정보 표시 / @아이디 / 본문
//   4.x 상세:   이름 / @아이디@서버 / 본문 / 2026년 12월 01일 오후 11:13 · 공개 · Web …
// 내보내기 파일에서 가져온 툿은 mastodon-export.ts 가 머리줄 하나짜리(exportHeader)로 적어 둔다.
import type { ChatItem } from "./chat-parse";

const HANDLE = /^@[A-Za-z0-9_](?:[\w.-]*\w)?(?:@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)?$/;
const FULL_HANDLE = /^@[^@\s]+@[^@\s]+$/;

const DATE = String.raw`(?:(?:\d{4}년 )?\d{1,2}월 \d{1,2}일|\d{4}\. ?\d{1,2}\. ?\d{1,2}\.?|[A-Z][a-z]{2} \d{1,2}(?:, \d{4})?)`;
const RELATIVE = String.raw`(?:방금(?: 전)?|오늘|\d+ ?(?:초|분|시간|일)(?: 전)?|(?:just )?now|today|\d+[smhd]|\d+ (?:second|minute|hour|day)s? ago)`;
// 5.0 은 시간 뒤에 화면 낭독기용 글("상세 정보 표시")이, 고친 툿은 * 가 붙는다
const TIME = new RegExp(String.raw`^(${DATE}|${RELATIVE})(상세 정보 표시|Expand this post)?(?: ?\*)?$`);
// 상세 화면 본문 아래의 전체 시각. 뒤에 "· 공개 · Web" 이 한 줄로 이어질 수도 있다
const FULL_TIME = new RegExp(String.raw`^(${DATE},? (?:(?:오전|오후) \d{1,2}:\d{2}|\d{1,2}:\d{2}(?: ?[AP]M)?))(?:\s*·.*)?$`);

const METRIC = /^\d[\d.,]*\s*(?:K|M|B|천|만|억)?$/i;
const METRIC_LABEL =
  /^(?:[\d.,]+\s*(?:K|M|B|천|만|억)?\s*)?(?:repl(?:y|ies)|quotes?|boosts?|likes?|favou?rites?|답글|답장|인용|부스트|좋아요|마음에 들어함)$/i;
const DOTS = /^[·•\s]+$/;
const VISIBILITY = /^(?:공개|조용한 공개|팔로워|특정 인물|Public|Quiet public|Unlisted|Followers|Followers only|Specific people|Private mention)$/i;
const ACTION =
  /^(?:Copy URL|Save post|Post options|More|Translate|Hide|Reply|Boost|Bookmark|URL 복사|게시물 저장|게시물 옵션|자세히|번역|숨기기|북마크)$/i;
// 머리줄 바로 위의 안내. 복사하면 앞 툿의 꼬리에 붙는다
const PREPEND =
  /^(?:고정됨|고정된 게시물|Pinned(?: post)?|이어지는 글타래|Continued thread|글타래에 답장|Replied in thread|개인적인 멘션|Private mention|.+ 님이 부스트했습니다|.+ boosted|.+ 님에게|Replied to .+)$/;
const PINNED = /^(?:고정됨|고정된 게시물|Pinned(?: post)?)$/;
// 내용 경고(CW) 접기 버튼
const CW_BUTTON = /^(?:무시하고 보기|게시물 숨기기|Show anyway|Hide post)$/;

const EXPORT_HEAD = /^(.+) \((@[^@\s()]+@[^@\s()]+)\) · (\d{4}년 \d{1,2}월 \d{1,2}일) ((?:오전|오후) \d{1,2}:\d{2})$/;

/** 내보내기 파일에서 가져온 툿의 머리줄. 본문과 헷갈리지 않게 한 줄에 다 적는다. */
export function exportHeader(name: string, acct: string, day: string, time: string) {
  return `${name} (@${acct}) · ${day} ${time}`;
}

/** 이름에 섞인 폭 없는 글자(커스텀 이모지 자리)를 뺀다 */
const clean = (s: string) => s.replace(/[\u200b\u200e\u200f\u2060\ufeff]/g, "").trim();
const isMetricTail = (s: string) => METRIC.test(s) || METRIC_LABEL.test(s) || DOTS.test(s) || ACTION.test(s);

type Header = {
  /** 머리가 시작하는 줄 (앞 툿의 본문은 여기 전까지) */
  start: number;
  bodyStart: number;
  name: string;
  time: string | null;
  /** 내보내기 파일에서 온 툿의 날짜 */
  date?: string;
  /** 다른 서비스에는 없는 모양인지 (형식 자동 판별용) */
  strong: boolean;
};

export function findMastodonHeaders(rawLines: string[]): Header[] {
  const lines = rawLines.map(clean);
  const out: Header[] = [];
  const prev = (i: number) => {
    for (i--; i >= 0 && !lines[i]; i--);
    return i;
  };
  const next = (i: number) => {
    for (i++; i < lines.length && !lines[i]; i++);
    return i;
  };

  for (let i = 0; i < lines.length; i++) {
    const ex = EXPORT_HEAD.exec(lines[i]);
    if (ex) {
      out.push({ start: i, bodyStart: i + 1, name: ex[1], date: ex[3], time: ex[4], strong: true });
      continue;
    }
    if (!HANDLE.test(lines[i])) continue;
    const handle = lines[i];
    const floor = out.at(-1)?.bodyStart ?? 0; // 앞 머리에서 이미 쓴 줄은 다시 보지 않는다
    const strongHandle = FULL_HANDLE.test(handle);
    // 이름이 이모지 그림뿐이면 복사했을 때 비어서, 그 자리에 앞 툿의 숫자가 온다. 그때는 아이디를 이름으로 쓴다.
    const named = (k: number) => k >= floor && !isMetricTail(lines[k]) && !HANDLE.test(lines[k]);

    const p = prev(i);

    // 5.0: 이름 / • / 시간 (/ *) / @아이디
    const t = p >= floor && lines[p] === "*" ? prev(p) : p;
    const time5 = t >= floor ? TIME.exec(lines[t]) : null;
    const dot = time5 ? prev(t) : -1;
    if (time5 && dot >= floor && lines[dot] === "•") {
      const n = prev(dot);
      const ok = named(n);
      out.push({ start: ok ? n : dot, bodyStart: i + 1, name: ok ? lines[n] : handle, time: time5[1], strong: true });
      continue;
    }

    const ok = named(p);
    const name = ok ? lines[p] : handle;
    const start = ok ? p : i;

    // 4.3: 시간 / 이름 / @아이디
    const b = prev(start);
    const time3 = b >= floor ? TIME.exec(lines[b]) : null;
    if (time3) {
      out.push({ start: b, bodyStart: i + 1, name, time: time3[1], strong: strongHandle || / 전$/.test(time3[1]) });
      continue;
    }

    // 4.6: 이름 / @아이디 / 시간
    const a = next(i);
    const time6 = a < lines.length ? TIME.exec(lines[a]) : null;
    if (time6) {
      out.push({ start, bodyStart: a + 1, name, time: time6[1], strong: strongHandle || / 전$/.test(time6[1]) });
      continue;
    }

    // 4.x 상세 화면: 머리에 시간이 없다. 본문에 적은 멘션과 구별하려고, 다음 머리 전에 전체 시각 줄이 있을 때만 머리로 본다.
    if (strongHandle && ok && p === i - 1 && (b < 0 || b < p - 1 || isMetricTail(lines[b]))) {
      for (let k = i + 1; k < lines.length; k++) {
        if (HANDLE.test(lines[k]) && (TIME.test(lines[prev(k)] ?? "") || TIME.test(lines[next(k)] ?? ""))) break;
        if (!isDetailTail(lines, k, lines.length)) continue;
        out.push({ start, bodyStart: i + 1, name, time: null, strong: true });
        break;
      }
    }
  }
  return out;
}

/** k 번째 줄부터가 상세 화면의 "시각 · 공개 범위 · 앱 · 숫자" 꼬리인지. 본문에 적은 날짜와 구별한다. */
function isDetailTail(lines: string[], k: number, end: number): boolean {
  const m = FULL_TIME.exec(lines[k]);
  if (!m) return false;
  if (lines[k].includes("·")) return true;
  // 앱 이름은 무엇이든 될 수 있어 모르는 줄 하나는 넘긴다
  let unknown = 0;
  for (let i = k + 1, seen = 0; i < end && seen < 6; i++) {
    const s = lines[i];
    if (!s) continue;
    seen++;
    if (VISIBILITY.test(s) || METRIC_LABEL.test(s) || (DOTS.test(s) && s.includes("·"))) return true;
    if (!METRIC.test(s) && ++unknown > 1) return false;
  }
  return false;
}

function trimBody(body: string[], time: string | null): { text: string; time: string | null } {
  const lines = body.map(clean);

  // 상세 화면: 본문 아래 전체 시각부터는 모두 꼬리
  for (let k = 0; k < lines.length; k++) {
    if (!isDetailTail(lines, k, lines.length)) continue;
    time = FULL_TIME.exec(lines[k])![1];
    body = body.slice(0, k);
    lines.length = k;
    break;
  }

  let from = 0;
  while (from < lines.length && (!lines[from] || PINNED.test(lines[from]))) from++;

  let end = lines.length;
  while (end > from && !lines[end - 1]) end--;
  // 다음 툿 위의 "○○ 님이 부스트했습니다" 등. 본문의 마지막 줄일 수도 있으니 숫자 줄 아래에 있을 때만 뺀다.
  let q = end;
  while (q > from && (!lines[q - 1] || PREPEND.test(lines[q - 1]))) q--;
  if (q > from && isMetricTail(lines[q - 1])) end = q;

  // 답글·부스트·좋아요 수와 버튼 이름. 숫자 줄은 본문과 빈 줄로 떨어져 있으므로, 본문에 붙은 숫자는 남긴다.
  let separated = false;
  while (end > from) {
    const s = lines[end - 1];
    if (!s) {
      separated = true;
      end--;
      continue;
    }
    if (!isMetricTail(s)) break;
    const above = end - 2 >= from ? lines[end - 2] : "";
    if (separated && above && !isMetricTail(above)) break;
    end--;
  }

  const text = body
    .slice(from, end)
    .filter((_, i) => !CW_BUTTON.test(lines[from + i]))
    .join("\n");
  return { text, time };
}

export function parseMastodon(lines: string[]): ChatItem[] {
  const headers = findMastodonHeaders(lines);
  const items: ChatItem[] = [];
  let lastDate: string | undefined;
  headers.forEach((h, k) => {
    const body = lines.slice(h.bodyStart, headers[k + 1]?.start ?? lines.length);
    if (h.date) {
      if (h.date !== lastDate) items.push({ type: "date", text: h.date });
      lastDate = h.date;
      items.push({ type: "msg", speaker: h.name, body: body.join("\n"), time: h.time });
      return;
    }
    const { text, time } = trimBody(body, h.time);
    items.push({ type: "msg", speaker: h.name, body: text, time });
  });
  return items;
}
