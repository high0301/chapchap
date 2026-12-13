// 로그 스크립트 JSON 양식과 검사. 서버(lib/scripts.ts)와 화면(양식 받기·미리 검사)이 같이 쓴다.
//
// {
//   "name": "문지기",                         스크립트 이름 (사용법 핸드아웃 제목에 쓴다)
//   "guide": "문지기에게 말을 걸어 보세요.",     (선택) 사용법 핸드아웃 맨 앞에 넣을 말
//   "entries": [
//     {
//       "keys": ["안녕", "인사"],              채팅에 "[@안녕]" 처럼 대괄호까지 쓰면 (문장 가운데도 됨) 대답한다
//       "mode": "sequence",                    sequence: 부를 때마다 다음 줄 (기본) · random: 아무 줄이나
//       "end": "stay",                         sequence 가 끝나면 stay: 마지막 줄 되풀이 (기본) · loop: 처음부터
//       "secret": false,                       true 면 사용법 핸드아웃의 키워드 목록에 싣지 않는다
//       "together": false,                     true 면 참가자 모두가 한 번씩 불러야 다음 줄이 나온다 (그 전에는 "기다리는 중")
//       "reveal": ["h1"],                      (선택) 이 키워드를 처음 부르면 공개할 숨은 핸드아웃
//       "lines": ["첫 줄", { "text": "둘째 줄", "reveal": ["h2"] }]   줄마다 공개할 핸드아웃도 걸 수 있다
//     }
//   ],
//   "fallback": ["무슨 말인지 모르겠군."],     (선택) 없는 키워드를 부르면 이 중 아무 줄이나
//   "handouts": [ { "key": "h1", "title": "낡은 지도", "body": "..." } ]   (선택) 숨겨 둘 핸드아웃
// }

export type ScriptLine = { text: string; reveal: string[] };
export type ScriptEntry = {
  keys: string[];
  mode: "sequence" | "random";
  end: "stay" | "loop";
  secret: boolean;
  /** 참가자(로그 캐릭터의 주인) 모두가 한 번씩 불러야 다음 줄이 나온다 */
  together: boolean;
  reveal: string[];
  lines: ScriptLine[];
};
export type ScriptHandout = { key: string; title: string; body: string };
export type Script = {
  name: string;
  guide: string;
  entries: ScriptEntry[];
  fallback: ScriptLine[];
  handouts: ScriptHandout[];
};

export const SCRIPT_SOURCE_MAX = 300_000; // JSON 파일 글자 수
export const SCRIPT_NAME_MAX = 40;
export const SCRIPT_GUIDE_MAX = 2000;
export const SCRIPT_ENTRIES_MAX = 300;
export const SCRIPT_KEYS_MAX = 10;
export const SCRIPT_KEY_MAX = 30;
export const SCRIPT_LINES_MAX = 200;
export const SCRIPT_LINE_MAX = 2000;
export const SCRIPT_HANDOUTS_MAX = 30;
// 핸드아웃 제목·설명 길이는 일반 핸드아웃과 같다 (lib/types.ts HANDOUT_TITLE_MAX, HANDOUT_BODY_MAX)
const TITLE_MAX = 60;
const BODY_MAX = 5000;

/** 키워드 비교용: 앞뒤 공백을 없애고, 가운데 공백은 하나로, 영문은 소문자로 */
export function normalizeKeyword(s: string) {
  return s.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/** 채팅에서 부르는 모양. 평소 대화의 "@이름" 으로 답변이 잘못 호출되지 않게 대괄호까지 갖춰야 한다. */
export const callOf = (key: string) => `[@${key}]`;

/** 글 하나에서 불러 줄 키워드 수 상한 */
export const SCRIPT_CALLS_MAX = 5;

/**
 * 채팅 글 속의 "[@키워드]" 를 나온 차례대로 [{ key: 비교용 키워드, raw: 쓴 그대로 }].
 * 문장 가운데에 있어도 된다 ("문지기에게 [@열쇠] 를 물었다"). 대괄호 안의 공백은 봐준다: "[@ 열쇠 ]" 도 된다.
 * SCRIPT_CALLS_MAX 개까지만 센다.
 */
export function keywordsOf(body: string) {
  const out: { key: string; raw: string }[] = [];
  for (const m of body.matchAll(/\[\s*@([^\n@[\]]+)\]/g)) {
    const raw = m[1].replace(/\s+/g, " ").trim();
    const key = normalizeKeyword(raw);
    if (key) out.push({ key, raw });
    if (out.length >= SCRIPT_CALLS_MAX) break;
  }
  return out;
}

export class ScriptError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function str(v: unknown, where: string, max: number, { required = true } = {}) {
  if (v === undefined || v === null) {
    if (required) throw new ScriptError(`${where} 가 없습니다.`);
    return "";
  }
  if (typeof v !== "string") throw new ScriptError(`${where} 는 글자(문자열)여야 합니다.`);
  const s = v.replace(/\r\n?/g, "\n").replace(/\s+$/, "");
  if (required && !s.trim()) throw new ScriptError(`${where} 가 비어 있습니다.`);
  if (s.length > max) throw new ScriptError(`${where} 는 ${max}자까지 쓸 수 있습니다.`);
  return s;
}

function list(v: unknown, where: string, max: number, { required = true } = {}): unknown[] {
  if (v === undefined || v === null) {
    if (required) throw new ScriptError(`${where} 가 없습니다.`);
    return [];
  }
  if (!Array.isArray(v)) throw new ScriptError(`${where} 는 목록([ ... ])이어야 합니다.`);
  if (required && v.length === 0) throw new ScriptError(`${where} 가 비어 있습니다.`);
  if (v.length > max) throw new ScriptError(`${where} 는 ${max}개까지 넣을 수 있습니다.`);
  return v;
}

function reveals(v: unknown, where: string) {
  return list(v, `${where}.reveal`, SCRIPT_HANDOUTS_MAX, { required: false }).map((k, i) =>
    str(k, `${where}.reveal[${i}]`, SCRIPT_KEY_MAX),
  );
}

function line(v: unknown, where: string): ScriptLine {
  if (typeof v === "string") return { text: str(v, where, SCRIPT_LINE_MAX), reveal: [] };
  if (!isObj(v)) throw new ScriptError(`${where} 는 글자이거나 { "text": ... } 여야 합니다.`);
  return { text: str(v.text, `${where}.text`, SCRIPT_LINE_MAX), reveal: reveals(v.reveal, where) };
}

/** JSON 글을 읽어 검사한다. 틀린 곳이 있으면 ScriptError (어디가 왜 틀렸는지 한글로). */
export function parseScript(source: string): Script {
  if (source.length > SCRIPT_SOURCE_MAX) throw new ScriptError(`파일이 너무 큽니다. (${SCRIPT_SOURCE_MAX.toLocaleString()}자까지)`);
  let raw: unknown;
  try {
    raw = JSON.parse(source.replace(/^﻿/, ""));
  } catch (e) {
    throw new ScriptError(`JSON 형식이 아닙니다. ${e instanceof Error ? e.message : ""}`.trim());
  }
  if (!isObj(raw)) throw new ScriptError("맨 바깥은 { ... } 여야 합니다.");

  const name = str(raw.name, "name", SCRIPT_NAME_MAX).replace(/\s+/g, " ").trim();
  const guide = str(raw.guide, "guide", SCRIPT_GUIDE_MAX, { required: false });

  const handouts = list(raw.handouts, "handouts", SCRIPT_HANDOUTS_MAX, { required: false }).map((h, i): ScriptHandout => {
    const where = `handouts[${i}]`;
    if (!isObj(h)) throw new ScriptError(`${where} 는 { "key", "title", "body" } 여야 합니다.`);
    return {
      key: str(h.key, `${where}.key`, SCRIPT_KEY_MAX).trim(),
      title: str(h.title, `${where}.title`, TITLE_MAX).replace(/\s+/g, " ").trim(),
      body: str(h.body, `${where}.body`, BODY_MAX, { required: false }),
    };
  });
  const handoutKeys = new Set<string>();
  for (const h of handouts) {
    if (handoutKeys.has(h.key)) throw new ScriptError(`handouts 의 key "${h.key}" 가 겹칩니다.`);
    handoutKeys.add(h.key);
  }

  const seen = new Map<string, number>();
  const entries = list(raw.entries, "entries", SCRIPT_ENTRIES_MAX).map((e, i): ScriptEntry => {
    const where = `entries[${i}]`;
    if (!isObj(e)) throw new ScriptError(`${where} 는 { "keys", "lines" } 여야 합니다.`);
    const keys = list(e.keys, `${where}.keys`, SCRIPT_KEYS_MAX).map((k, j) => {
      // "[@열쇠]", "@열쇠" 처럼 부르는 모양으로 써도 키워드만 남긴다
      const key = str(k, `${where}.keys[${j}]`, SCRIPT_KEY_MAX)
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^\[\s*(.*?)\s*\]$/, "$1")
        .replace(/^@\s*/, "");
      if (!key || /[@[\]\n]/.test(key)) throw new ScriptError(`${where}.keys[${j}] 에는 @ 와 [ ] 를 빼고 키워드만 쓰세요.`);
      const n = normalizeKeyword(key);
      const dup = seen.get(n);
      if (dup !== undefined) throw new ScriptError(`키워드 "${key}" 가 entries[${dup}] 와 겹칩니다.`);
      seen.set(n, i);
      return key;
    });
    const mode = e.mode ?? "sequence";
    if (mode !== "sequence" && mode !== "random") throw new ScriptError(`${where}.mode 는 "sequence" 또는 "random" 입니다.`);
    const end = e.end ?? "stay";
    if (end !== "stay" && end !== "loop") throw new ScriptError(`${where}.end 는 "stay" 또는 "loop" 입니다.`);
    if (e.secret !== undefined && typeof e.secret !== "boolean") throw new ScriptError(`${where}.secret 은 true 또는 false 입니다.`);
    if (e.together !== undefined && typeof e.together !== "boolean") throw new ScriptError(`${where}.together 는 true 또는 false 입니다.`);
    return {
      keys,
      mode,
      end,
      secret: e.secret === true,
      together: e.together === true,
      reveal: reveals(e.reveal, where),
      lines: list(e.lines, `${where}.lines`, SCRIPT_LINES_MAX).map((l, j) => line(l, `${where}.lines[${j}]`)),
    };
  });

  const fallback = list(raw.fallback, "fallback", SCRIPT_LINES_MAX, { required: false }).map((l, j) => line(l, `fallback[${j}]`));

  // 공개할 핸드아웃이 handouts 에 있는지
  const check = (keys: string[], where: string) => {
    for (const k of keys) if (!handoutKeys.has(k)) throw new ScriptError(`${where} 의 "${k}" 는 handouts 에 없는 key 입니다.`);
  };
  entries.forEach((e, i) => {
    check(e.reveal, `entries[${i}].reveal`);
    e.lines.forEach((l, j) => check(l.reveal, `entries[${i}].lines[${j}].reveal`));
  });
  fallback.forEach((l, j) => check(l.reveal, `fallback[${j}].reveal`));

  return { name, guide, entries, fallback, handouts };
}

/**
 * 사용법 핸드아웃 설명. 스크립트를 올릴 때마다 언제나 모두에게 공개된다(lib/scripts.ts).
 * 명령어 안내([@키워드] 쓰는 법과 예시)는 늘 들어가고, 숨긴(secret) 키워드는 목록에 싣지 않는다.
 */
export function scriptGuideBody(s: Script) {
  const shown = s.entries.filter((e) => !e.secret);
  const example = callOf(shown[0]?.keys[0] ?? "키워드");
  const parts = [
    `이 로그에는 「${s.name}」 스크립트가 있습니다.`,
    [
      "사용법",
      `· 채팅에 ${example} 처럼 대괄호와 @ 를 갖춰 쓰면, 정해진 문장이 그 글 아래에 나옵니다.`,
      `· 문장 가운데에 넣어도 됩니다. 예: 음, 잘 모르겠어. ${example}`,
      `· 한 글에 ${SCRIPT_CALLS_MAX}개까지 입력할 수 있습니다.`,
      "· 대괄호가 없는 @ 로는 답변이 호출되지 않습니다.",
      "· 대답은 모두에게 보이고, 차례로 나오는 문장은 방 전체가 함께 넘깁니다.",
      "· 대답이 붙은 글은 고칠 수 없고 지우기만 됩니다.",
    ].join("\n"),
  ];
  if (s.guide.trim()) parts.push(s.guide.trim());
  if (shown.length) {
    parts.push(
      [
        "키워드",
        ...shown.map((e) => {
          const tags = [e.mode === "random" && "무작위", e.together && "모두 답하면 다음으로"].filter(Boolean);
          return `· ${e.keys.map(callOf).join(" / ")}${tags.length ? `  (${tags.join(", ")})` : ""}`;
        }),
      ].join("\n"),
    );
  }
  if (s.entries.some((e) => e.together)) {
    parts.push("\"모두 답하면 다음으로\" 키워드는 참가자 모두가 한 번씩 입력해야 다음 문장이 나옵니다. 그 전까지는 몇 명이 답했는지만 보입니다.");
  }
  if (shown.length < s.entries.length) parts.push("목록에 없는 키워드도 있습니다.");
  if (s.fallback.length) parts.push("없는 키워드를 입력하면 기본 대답이 나옵니다.");
  if (s.handouts.length) parts.push("어떤 대답은 숨겨진 핸드아웃을 열기도 합니다.");
  const body = parts.join("\n\n");
  return body.length > BODY_MAX ? body.slice(0, BODY_MAX - 1) + "…" : body;
}

export const scriptGuideTitle = (s: Script) => {
  const t = `${s.name} 사용법`;
  return t.length > TITLE_MAX ? t.slice(0, TITLE_MAX - 1) + "…" : t;
};

/** "양식 받기" 로 내려받는 예시 */
export const SCRIPT_TEMPLATE = {
  name: "문지기",
  guide: "성문 앞의 문지기에게 말을 걸어 보세요.",
  entries: [
    {
      keys: ["안녕하세요", "인사"],
      mode: "sequence",
      end: "stay",
      lines: ["...누구지?", "이 문은 아무나 지나갈 수 없다.", "볼일이 없으면 돌아가라."],
    },
    {
      keys: ["열쇠"],
      mode: "sequence",
      reveal: ["map"],
      lines: [
        "열쇠? 그런 건 없다. 하지만 탑지기에게 먼저 허가를 받는다면 들여보낼 수 있지.",
        { text: "이걸 가져가라.", reveal: ["letter"] },
      ],
    },
    {
      keys: ["날씨"],
      mode: "random",
      lines: ["비가 올 것 같군.", "오늘은 맑다.", "바람이 차다."],
    },
    {
      keys: ["비밀번호"],
      secret: true,
      lines: ["...어떻게 그걸 알았지?"],
    },
  ],
  fallback: ["무슨 말인지 모르겠군.", "..."],
  handouts: [
    { key: "map", title: "낡은 지도", body: "탑으로 가는 길이 그려져 있다." },
    { key: "letter", title: "문지기의 편지", body: "탑지기에게 이 편지를 보여 주면 문을 열어 줄 것이다." },
  ],
};
