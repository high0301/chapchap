// 카카오톡 / 트위터 / 마스토돈에서 복사한 대화 텍스트를 메시지 목록으로 바꾼다.
// 서버(게시물 보기)와 클라이언트(작성 중 미리보기) 양쪽에서 같은 결과를 내도록 순수 함수로만 둔다.
import { startsWithLink } from "./chat-links";
import { findMastodonHeaders, parseMastodon } from "./mastodon-parse";

export type ChatFormat = "kakao" | "twitter" | "mastodon" | "text";
export const CHAT_FORMATS: { value: ChatFormat; label: string }[] = [
  { value: "kakao", label: "카카오톡" },
  { value: "twitter", label: "트위터" },
  { value: "mastodon", label: "마스토돈" },
  { value: "text", label: "이름: 내용" },
];

export type ChatSide = "left" | "right";
export type ChatItem =
  | { type: "date"; text: string }
  | { type: "msg"; speaker: string; body: string; time: string | null };

/** 화자별 표시 설정. name 은 원문에 나온 이름 그대로. */
export type ChatSpeaker = { name: string; label: string; side: ChatSide };

const splitLines = (raw: string) => raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");

// ---------- 카카오톡 ----------

const AMPM = String.raw`(?:오전|오후|AM|PM)`;
// PC 내보내기·복사: [이름] [오후 3:24] 내용
const KAKAO_PC = new RegExp(String.raw`^\[(.+?)\] \[(${AMPM} \d{1,2}:\d{2})\] ?(.*)$`);
// PC 날짜 구분선: --------------- 2024년 1월 5일 금요일 ---------------
// 다른 형식에서도 "----내용----" 절취선으로 쓴다 (withDividers). 가운데 글자는 - 로 시작하지 않아야 한다.
const KAKAO_PC_DATE = /^-{4,}\s*([^-\s].*?)\s*-{4,}$/;
// 모바일 내보내기: 2024년 1월 5일 오후 3:24, 이름 : 내용 (안드로이드) / 2024. 1. 5. 오후 3:24, 이름 : 내용 (iOS)
const KAKAO_MOBILE_PREFIX = new RegExp(
  String.raw`^(\d{4})(?:년 |\. )(\d{1,2})(?:월 |\. )(\d{1,2})(?:일|\.)? (${AMPM} \d{1,2}:\d{2}),? ?(.*)$`,
);
// 모바일 날짜 줄: 2024년 1월 5일 금요일 / 2024년 1월 5일 오후 3:24 (이름 없는 줄)
const KAKAO_MOBILE_DATE = /^\d{4}년 \d{1,2}월 \d{1,2}일( \S+요일)?$/;
const KAKAO_SYSTEM = /(들어왔습니다|나갔습니다|초대했습니다|내보냈습니다|가렸습니다|메시지를 삭제했습니다)\.?$/;

function parseKakao(raw: string): ChatItem[] {
  const items: ChatItem[] = [];
  let last: Extract<ChatItem, { type: "msg" }> | null = null;
  let started = false;
  let lastDate: string | null = null;

  const pushDate = (text: string) => {
    if (text === lastDate) return;
    lastDate = text;
    items.push({ type: "date", text });
    last = null;
  };

  for (const line of splitLines(raw)) {
    const pc = KAKAO_PC.exec(line);
    if (pc) {
      started = true;
      last = { type: "msg", speaker: pc[1], body: pc[3], time: pc[2] };
      items.push(last);
      continue;
    }
    const divider = KAKAO_PC_DATE.exec(line.trim());
    if (divider) {
      started = true;
      pushDate(divider[1]);
      continue;
    }
    const mobile = KAKAO_MOBILE_PREFIX.exec(line);
    if (mobile) {
      started = true;
      const [, y, m, d, time, rest] = mobile;
      const sep = rest.indexOf(" : ");
      if (sep < 0) {
        // "…, 홍길동님이 들어왔습니다." 같은 알림, 또는 날짜만 있는 줄
        last = null;
        continue;
      }
      pushDate(`${y}년 ${Number(m)}월 ${Number(d)}일`);
      last = { type: "msg", speaker: rest.slice(0, sep), body: rest.slice(sep + 3), time };
      items.push(last);
      continue;
    }
    if (KAKAO_MOBILE_DATE.test(line.trim())) {
      started = true;
      last = null; // 날짜는 메시지 줄의 날짜로 넣는다
      continue;
    }
    // 첫 메시지 전의 "○○ 님과 카카오톡 대화", "저장한 날짜 : …" 같은 머리말은 버린다.
    if (!started) continue;
    if (KAKAO_SYSTEM.test(line.trim()) && !line.startsWith(" ")) {
      last = null;
      continue;
    }
    // 여러 줄 메시지의 다음 줄
    if (last) last.body += "\n" + line;
  }
  return finish(items);
}

// ---------- 트위터 (타래·멘션 복사) ----------

const HANDLE = /^@[A-Za-z0-9_]{1,15}$/;
// 한 줄 머리: 홍길동 @hong · 11월 20일
const TW_ONE_LINE = /^(.+?)\s+(@[A-Za-z0-9_]{1,15})\s*·\s*(.+)$/;
// 5분 / 3h / 11월 20일 / 2024년 11월 20일 / Nov 20, 2024 / 오후 3:24 · 2024년 11월 20일 / 3:24 PM · Nov 20, 2024
const TW_TIME =
  /^(?:\d{1,2}\s*(?:초|분|시간|일|s|m|h|d)|(?:\d{4}년 )?\d{1,2}월 \d{1,2}일|[A-Z][a-z]{2} \d{1,2}(?:, \d{4})?|(?:오전|오후|AM|PM) \d{1,2}:\d{2}.*|\d{1,2}:\d{2} ?(?:AM|PM).*)$/;
// 좋아요·리트윗·조회수 같은 숫자 줄
const TW_METRIC = /^[\d.,]+\s*(K|M|B|천|만|억)?(\s*(회|조회수|Views?))?$/i;
const TW_NOISE =
  /^(·|Replying to|and|및|\d+ others|Show more|더 보기|Translate post|게시물 번역하기|Show this thread|이 스레드 보기|Show replies|답글 보기|Quote|인용|Pinned|고정됨|Promoted|광고|Views|조회수|.*님에게 보내는 답글|.* reposted|.*님이 재게시함|.*님이 리포스트함)$/i;

const isTail = (s: string) => s === "" || TW_METRIC.test(s) || TW_TIME.test(s) || TW_NOISE.test(s);

type TwHeader = { nameLine: number; bodyStart: number; name: string; time: string | null };

function findTwitterHeaders(lines: string[]): TwHeader[] {
  const out: TwHeader[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const one = TW_ONE_LINE.exec(line);
    if (one) {
      out.push({ nameLine: i, bodyStart: i + 1, name: one[1], time: one[3] });
      continue;
    }
    if (!HANDLE.test(line) || i === 0) continue;
    const name = lines[i - 1].trim();
    if (!name || HANDLE.test(name) || TW_NOISE.test(name) || TW_METRIC.test(name)) continue;
    const next = lines[i + 1]?.trim() ?? "";
    const before = i >= 2 ? lines[i - 2].trim() : "";
    // 이름 줄 다음에 핸들만 있는 줄. 바로 뒤가 "·"·시간이거나, 이름 줄 앞이 비었거나 앞 트윗의 숫자 줄일 때만 머리로 본다.
    if (!(next === "·" || TW_TIME.test(next) || i === 1 || isTail(before))) continue;
    let j = i + 1;
    let time: string | null = null;
    while (j < lines.length) {
      const s = lines[j].trim();
      if (s === "·") j++;
      else if (time === null && TW_TIME.test(s)) {
        time = s;
        j++;
      } else break;
    }
    out.push({ nameLine: i - 1, bodyStart: j, name, time });
  }
  return out;
}

function parseTwitter(raw: string): ChatItem[] {
  const lines = splitLines(raw);
  const headers = findTwitterHeaders(lines);
  const items: ChatItem[] = [];
  headers.forEach((h, k) => {
    const end = headers[k + 1]?.nameLine ?? lines.length;
    const body = lines.slice(h.bodyStart, end);
    let time = h.time;
    // 앞쪽: "Replying to @a and @b" 같은 답글 대상
    while (body.length && (TW_NOISE.test(body[0].trim()) || HANDLE.test(body[0].trim()) || body[0].trim() === "")) body.shift();
    // 뒤쪽: 숫자(좋아요 등)·시간·"·" 줄. 상세 화면의 큰 트윗은 시간이 본문 아래에 있다.
    while (body.length && isTail(body[body.length - 1].trim())) {
      const s = body.pop()!.trim();
      if (!time && TW_TIME.test(s)) time = s;
    }
    const text = body.filter((l) => !/^(Translate post|게시물 번역하기|Show more|더 보기)$/i.test(l.trim())).join("\n");
    items.push({ type: "msg", speaker: h.name, body: text, time });
  });
  return finish(items);
}

// ---------- 이름: 내용 ----------

const TEXT_LINE = /^([^:：\n]{1,30}?)\s*[:：]\s?(.*)$/;

function parseText(raw: string): ChatItem[] {
  const items: ChatItem[] = [];
  let last: Extract<ChatItem, { type: "msg" }> | null = null;
  for (const line of splitLines(raw)) {
    // 주소로 시작하는 줄은 "https" 를 이름으로 읽지 않고 앞 메시지에 잇는다
    const m = startsWithLink(line) ? null : TEXT_LINE.exec(line);
    if (m && m[1].trim()) {
      last = { type: "msg", speaker: m[1].trim(), body: m[2], time: null };
      items.push(last);
    } else if (last) {
      last.body += "\n" + line;
    } else if (line.trim()) {
      // 이름 없이 시작하는 앞부분은 지문으로 둔다
      last = { type: "msg", speaker: "", body: line, time: null };
      items.push(last);
    }
  }
  return finish(items);
}

/** 메시지 앞뒤 빈 줄을 다듬고, 빈 메시지와 뒤에 아무것도 없는 날짜 구분선을 뺀다. */
function finish(items: ChatItem[]): ChatItem[] {
  const out: ChatItem[] = [];
  for (const it of items) {
    if (it.type === "msg") {
      const body = it.body.replace(/^\s*\n/, "").replace(/\s+$/, "");
      if (!body) continue;
      out.push({ ...it, body });
    } else {
      if (out.at(-1)?.type === "date") out.pop();
      out.push(it);
    }
  }
  if (out.at(-1)?.type === "date") out.pop();
  return out;
}

// ---------- 공용 ----------

/** 붙여 넣은 텍스트가 어떤 형식인지 앞부분을 보고 짐작한다. */
export function detectFormat(raw: string): ChatFormat {
  const lines = splitLines(raw).slice(0, 300);
  const kakao = lines.findIndex((l) => KAKAO_PC.test(l) || (KAKAO_MOBILE_PREFIX.test(l) && l.includes(" : ")));
  // 트위터와 머리줄이 비슷해서, 마스토돈에만 있는 모양(@아이디@서버, "5분 전" 등)이 있을 때만 마스토돈으로 본다.
  // 툿 안에 카톡 대화를 옮겨 적기도 하므로 카카오톡과는 먼저 나온 쪽을 따른다.
  const mastodon = findMastodonHeaders(lines);
  const strong = mastodon.find((h) => h.strong);
  if (strong && (kakao < 0 || strong.start < kakao)) return "mastodon";
  if (kakao >= 0) return "kakao";
  if (findTwitterHeaders(lines).length >= 1) return "twitter";
  if (mastodon.length >= 1) return "mastodon";
  return "text";
}

export function parseChat(raw: string, format: ChatFormat): ChatItem[] {
  if (format === "kakao") return parseKakao(raw);
  if (format === "mastodon") return withDividers(raw, (part) => finish(parseMastodon(splitLines(part))));
  return withDividers(raw, format === "twitter" ? parseTwitter : parseText);
}

/**
 * "----내용----" 줄을 절취선으로 본다. 카카오톡 PC 의 날짜 구분선과 같은 모양이라 카카오톡은 이미 그렇게 읽고,
 * 다른 형식은 절취선마다 원문을 끊어 따로 읽은 뒤 사이에 절취선을 넣는다.
 * (끊어 읽으므로 절취선 앞 트윗·메시지에 절취선 뒤 줄이 붙지 않는다)
 */
function withDividers(raw: string, parse: (raw: string) => ChatItem[]): ChatItem[] {
  const out: ChatItem[] = [];
  let chunk: string[] = [];
  const flush = () => {
    out.push(...parse(chunk.join("\n")));
    chunk = [];
  };
  for (const line of splitLines(raw)) {
    const divider = KAKAO_PC_DATE.exec(line.trim());
    if (!divider) {
      chunk.push(line);
      continue;
    }
    flush();
    out.push({ type: "date", text: divider[1] });
  }
  flush();
  return out;
}

/** 나온 순서대로의 화자 이름 (이름 없는 지문은 뺀다) */
export function speakersOf(items: ChatItem[]): string[] {
  const seen = new Set<string>();
  for (const it of items) if (it.type === "msg" && it.speaker) seen.add(it.speaker);
  return [...seen];
}

/**
 * 저장된 설정과 실제 화자 목록을 합친다. 설정이 없는 화자는 두 번째로 나온 사람만 오른쪽, 나머지는 왼쪽.
 */
export function resolveSpeakers(names: string[], saved: ChatSpeaker[]): ChatSpeaker[] {
  const byName = new Map(saved.map((s) => [s.name, s]));
  return names.map((name, i) => byName.get(name) ?? { name, label: name, side: i === 1 ? "right" : "left" });
}

export function isChatFormat(v: unknown): v is ChatFormat {
  return CHAT_FORMATS.some((f) => f.value === v);
}
