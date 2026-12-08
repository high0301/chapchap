// 캘린더·챌린지에서 서버와 화면이 같이 쓰는 값과 계산. 날짜는 모두 서울 기준 "YYYY-MM-DD" 문자열로 다룬다.

export const CHALLENGE_TITLE_MAX = 40;
export const CHALLENGE_REWARD_MAX = 100;
export const CHALLENGE_CUSTOM_DAYS_MAX = 365;
/** 한 사람이 둘 수 있는 챌린지 수 (끝난 것 포함) */
export const CHALLENGES_MAX = 200;

export type ChallengePeriod = "week" | "month" | "custom";

export const CHALLENGE_PERIODS: { key: ChallengePeriod; label: string }[] = [
  { key: "week", label: "일주일" },
  { key: "month", label: "한 달" },
  { key: "custom", label: "직접 정하기" },
];

export function isChallengePeriod(v: unknown): v is ChallengePeriod {
  return v === "week" || v === "month" || v === "custom";
}

/**
 * 챌린지 도장으로 고를 수 있는 기본 도트 그림. 16px 칸이 가로로 이어진 시트에서 frame 번째 칸을 쓴다.
 * 출처: GrafxKid "Mini FX, Items & UI" (https://grafxkid.itch.io/mini-fx-items-ui) — CC0 1.0, 출처 표기 불필요.
 * 이 밖에 직접 올린 그림(stamp_images)도 'img:<id>' 로 고를 수 있다.
 */
export const STAMP_DOTS = [
  { key: "heart", label: "하트", src: "/particles/heart.png", frames: 4, frame: 0 },
  { key: "coin", label: "동전", src: "/particles/coin.png", frames: 4, frame: 0 },
  { key: "apple", label: "사과", src: "/particles/fruits.png", frames: 7, frame: 0 },
  { key: "grape", label: "포도", src: "/particles/fruits.png", frames: 7, frame: 4 },
  { key: "candy", label: "사탕", src: "/particles/candies.png", frames: 3, frame: 2 },
  { key: "ice-cream", label: "아이스크림", src: "/particles/ice-cream.png", frames: 4, frame: 0 },
  { key: "cake", label: "케이크", src: "/calendar/cake.png", frames: 2, frame: 0 },
  { key: "chocolate", label: "초콜릿", src: "/calendar/chocolate.png", frames: 2, frame: 1 },
  { key: "milk", label: "우유", src: "/calendar/milk.png", frames: 3, frame: 1 },
  { key: "drink", label: "음료", src: "/calendar/drinks.png", frames: 4, frame: 2 },
  { key: "salad", label: "샐러드", src: "/calendar/salad.png", frames: 1, frame: 0 },
  { key: "present", label: "선물", src: "/particles/presents.png", frames: 3, frame: 1 },
] as const;

export const DEFAULT_STAMP = "heart";

/**
 * 할 일 100% 도장으로 고를 수 있는 기본 그림 (도트 그림은 챌린지 도장 전용).
 * 이 밖에 직접 올린 그림도 'img:<id>' 로 고를 수 있다.
 */
export const TODO_STAMPS = [
  { key: "good-red", label: "참 잘했어요 (빨강)", src: "/calendar/good-red.webp" },
  { key: "good-purple", label: "참 잘했어요 (보라)", src: "/calendar/good-purple.webp" },
] as const;

export const DEFAULT_TODO_STAMP = "good-red";
/** 한 사람이 올릴 수 있는 도장 그림 수 */
export const STAMP_IMAGES_MAX = 40;

/** 도장 그림 key: 도트 그림 key 이거나 'img:<stamp_images.id>' */
export function isStampKey(v: unknown): v is string {
  return typeof v === "string" && (STAMP_DOTS.some((d) => d.key === v) || /^img:\d{1,9}$/.test(v));
}

/** 할 일 도장 그림 key: 기본 할 일 도장 key 이거나 'img:<stamp_images.id>' */
export function isTodoStampKey(v: unknown): v is string {
  return typeof v === "string" && (TODO_STAMPS.some((d) => d.key === v) || /^img:\d{1,9}$/.test(v));
}

/** 'img:12' → 12. 기본 그림이면 null */
export function stampImageId(key: string) {
  const m = /^img:(\d{1,9})$/.exec(key);
  return m ? Number(m[1]) : null;
}

/** 화면에 그릴 도장 그림. dot: 도트 시트의 한 칸 · img: 직접 올린 그림(pixel 이면 작은 도트 그림) */
export type StampView =
  | { kind: "dot"; src: string; frames: number; frame: number }
  | { kind: "img"; src: string; pixel: boolean };

export type StampImage = { id: number; key: string; view: StampView };

export const stampImageUrl = (id: number) => `/api/stamps/${id}`;

/**
 * key 를 그릴 그림으로 바꾼다. 지워진 그림 등 알 수 없으면 fallback(기본은 챌린지 기본 도트 그림).
 * 할 일 도장은 fallback 으로 DEFAULT_TODO_STAMP 를 넘긴다.
 */
export function stampView(
  key: string | null | undefined,
  images: StampImage[],
  fallback: string = DEFAULT_STAMP,
): StampView {
  const dot = STAMP_DOTS.find((d) => d.key === key);
  if (dot) return { kind: "dot", src: dot.src, frames: dot.frames, frame: dot.frame };
  const todo = TODO_STAMPS.find((d) => d.key === key);
  if (todo) return { kind: "img", src: todo.src, pixel: false };
  const img = images.find((i) => i.key === key);
  if (img) return img.view;
  return key === fallback ? stampView(DEFAULT_STAMP, []) : stampView(fallback, images, fallback);
}

export type Challenge = {
  id: number;
  title: string;
  /** 도장 그림 key */
  icon: string;
  period: ChallengePeriod;
  startDay: string;
  endDay: string;
  goal: number;
  reward: string | null;
  /** 도장을 찍은 날들, 오름차순 */
  checks: string[];
  completedAt: string | null;
  xp: number;
};

export type ChallengeStatus = "upcoming" | "active" | "success" | "failed";

export function challengeStatus(c: Pick<Challenge, "startDay" | "endDay" | "completedAt">, today: string): ChallengeStatus {
  if (c.completedAt) return "success";
  if (today > c.endDay) return "failed";
  if (today < c.startDay) return "upcoming";
  return "active";
}

/** 달성했을 때 화면에 띄울 것 */
export type ChallengeSuccess = {
  title: string;
  reward: string | null;
  xp: number;
  /** 달성 전후의 레벨. 다르면 레벨 업 */
  levelBefore: number;
  levelAfter: number;
  totalXp: number;
};

export type CalendarData = {
  today: string;
  /** 할 일 100% 도장이 찍힌 날들. unseen 은 아직 캘린더에서 찍히는 모션을 못 본 날, stamp 는 그날 찍힌 그림 key */
  stamps: { day: string; unseen: boolean; stamp: string }[];
  /** 할 일 100% 도장으로 쓰는 그림 key */
  todoStamp: string;
  /** 직접 올린 도장 그림 */
  stampImages: StampImage[];
  challenges: Challenge[];
  xp: number;
};

// ---------- 날짜 ----------

const toUtc = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  return fromUtc(toUtc(v)) === v;
}

export function addDays(day: string, n: number) {
  return fromUtc(toUtc(day) + n * 86_400_000);
}

/** a 부터 b 까지 며칠인지 (둘 다 포함). b 가 a 보다 앞이면 0 */
export function daysInclusive(a: string, b: string) {
  return Math.max(0, Math.round((toUtc(b) - toUtc(a)) / 86_400_000) + 1);
}

/** 그 달의 날 수 (month: 1~12) */
export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 그 날의 요일 (0: 일요일) */
export function weekdayOf(day: string) {
  return new Date(toUtc(day)).getUTCDay();
}

/**
 * 기간의 마지막 날. 일주일은 7일, 한 달은 다음 달 같은 날의 전날(1월 31일 시작이면 2월 말일까지), 직접 정하면 days 일.
 */
export function periodEndDay(start: string, period: ChallengePeriod, days = 7) {
  if (period === "week") return addDays(start, 6);
  if (period === "custom") return addDays(start, Math.max(1, days) - 1);
  const [y, m, d] = start.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return addDays(`${ny}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`, -1);
}

// ---------- 경험치·레벨 ----------

/** 챌린지를 달성하면 받는 경험치: 목표 도장 수가 많을수록 많이 받는다 */
export function challengeXp(goal: number) {
  return 30 + goal * 10;
}

/** level 에서 다음 레벨까지 필요한 경험치 */
export function xpToNext(level: number) {
  return 100 + (level - 1) * 50;
}

/** 쌓은 경험치로 레벨과 이번 레벨 안에서 모은 양을 구한다. 레벨은 1부터. */
export function levelOf(totalXp: number) {
  let level = 1;
  let rest = Math.max(0, totalXp);
  while (rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, need: xpToNext(level) };
}
