"use server";

import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getCalendar, markStampsSeen, ownsStamp, setChallengeCheck } from "@/lib/calendar";
import { AVATAR_MAX_BYTES, normalizeStamp, sniffImage } from "@/lib/image";
import {
  CHALLENGE_CUSTOM_DAYS_MAX,
  CHALLENGE_REWARD_MAX,
  CHALLENGE_TITLE_MAX,
  CHALLENGES_MAX,
  DEFAULT_STAMP,
  DEFAULT_TODO_STAMP,
  STAMP_IMAGES_MAX,
  daysInclusive,
  isChallengePeriod,
  isDay,
  periodEndDay,
  type CalendarData,
  type ChallengeSuccess,
} from "@/lib/challenge-shared";

const oneLine = (raw: unknown) => String(raw ?? "").replace(/\s+/g, " ").trim();

export type ChallengeInput = {
  title: string;
  icon: string;
  period: string;
  /** period 가 custom 일 때의 일 수 */
  days?: number;
  startDay: string;
  goal: number;
  reward: string;
};

/** 챌린지를 만들고 새 캘린더 데이터를 돌려준다 */
export async function createChallenge(input: ChallengeInput): Promise<{ error?: string; data?: CalendarData }> {
  const user = await requireUser();
  const title = oneLine(input.title);
  const reward = oneLine(input.reward);
  if (!title) return { error: "챌린지 이름을 입력하세요." };
  if (title.length > CHALLENGE_TITLE_MAX) return { error: `챌린지 이름은 ${CHALLENGE_TITLE_MAX}자까지 쓸 수 있습니다.` };
  if (reward.length > CHALLENGE_REWARD_MAX) return { error: `보상은 ${CHALLENGE_REWARD_MAX}자까지 쓸 수 있습니다.` };
  if (!(await ownsStamp(user.id, input.icon))) return { error: "도장 그림을 고르세요." };
  if (!isChallengePeriod(input.period)) return { error: "기간을 고르세요." };
  if (!isDay(input.startDay)) return { error: "시작하는 날을 고르세요." };
  const days = Number(input.days);
  if (input.period === "custom" && !(Number.isInteger(days) && days >= 1 && days <= CHALLENGE_CUSTOM_DAYS_MAX)) {
    return { error: `기간은 1일부터 ${CHALLENGE_CUSTOM_DAYS_MAX}일까지 정할 수 있습니다.` };
  }
  const endDay = periodEndDay(input.startDay, input.period, days);
  const length = daysInclusive(input.startDay, endDay);
  const goal = Number(input.goal);
  if (!Number.isInteger(goal) || goal < 1 || goal > length) return { error: `목표 도장 수는 1부터 ${length}까지예요.` };

  const [{ count, past }] = await sql<{ count: number; past: boolean }[]>`
    select (select count(*)::int from challenges where user_id = ${user.id}) as count,
      ${endDay}::date < (now() at time zone 'Asia/Seoul')::date as past`;
  if (past) return { error: "이미 지나간 기간이에요. 시작하는 날을 다시 골라 주세요." };
  if (count >= CHALLENGES_MAX) return { error: `챌린지는 ${CHALLENGES_MAX}개까지 둘 수 있습니다. 끝난 챌린지를 지워 주세요.` };

  await sql`
    insert into challenges (user_id, title, icon, period, start_day, end_day, goal, reward)
    values (${user.id}, ${title}, ${input.icon}, ${input.period}, ${input.startDay}, ${endDay}, ${goal}, ${reward || null})`;
  return { data: await getCalendar(user.id) };
}

/** 챌린지 도장을 찍거나 뗀다. 목표에 닿으면 success 가 온다. */
export async function checkChallenge(
  id: number,
  day: string,
  checked: boolean,
): Promise<{ error?: string; checks?: string[]; success?: ChallengeSuccess }> {
  const user = await requireUser();
  if (!Number.isInteger(id) || !isDay(day)) return { error: "잘못된 요청입니다." };
  return setChallengeCheck(user.id, id, day, checked === true);
}

/** 챌린지를 지운다. 달성해 받은 경험치는 그대로 남는다. */
export async function deleteChallenge(id: number): Promise<{ error?: string; ok?: number }> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from challenges where id = ${id} and user_id = ${user.id}`;
  return { ok: Date.now() };
}

/** 캘린더에서 찍히는 모션을 보여 준 할 일 도장을 본 것으로 남긴다 */
export async function seeStamps(): Promise<{ error?: string; ok?: number }> {
  const user = await requireUser();
  await markStampsSeen(user.id);
  return { ok: Date.now() };
}

// ---------- 내 도장 그림 ----------

/** 도장 그림을 하나 올리고 새 캘린더 데이터를 돌려준다 */
export async function uploadStamp(form: FormData): Promise<{ error?: string; data?: CalendarData }> {
  const user = await requireUser();
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "그림을 고르세요." };
  if (file.size > AVATAR_MAX_BYTES) return { error: `그림은 ${AVATAR_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 그림만 올릴 수 있습니다." };
  let image: Awaited<ReturnType<typeof normalizeStamp>>;
  try {
    image = await normalizeStamp(raw);
  } catch {
    return { error: "그림을 읽을 수 없습니다." };
  }
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from stamp_images where user_id = ${user.id}`;
  if (count >= STAMP_IMAGES_MAX) return { error: `도장 그림은 ${STAMP_IMAGES_MAX}개까지 올릴 수 있습니다.` };
  await sql`insert into stamp_images (user_id, image, pixel) values (${user.id}, ${image.data}, ${image.pixel})`;
  return { data: await getCalendar(user.id) };
}

/**
 * 올린 도장 그림을 지운다. 이 그림을 쓰던 할 일 도장·챌린지는 각각의 기본 그림으로 바뀐다
 * (이미 찍힌 날의 도장도 기본 그림으로 보인다).
 */
export async function deleteStamp(id: number): Promise<{ error?: string; data?: CalendarData }> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const key = `img:${id}`;
  await sql.begin(async (tx) => {
    await tx`delete from stamp_images where id = ${id} and user_id = ${user.id}`;
    await tx`update users set todo_stamp = ${DEFAULT_TODO_STAMP} where id = ${user.id} and todo_stamp = ${key}`;
    await tx`update challenges set icon = ${DEFAULT_STAMP} where user_id = ${user.id} and icon = ${key}`;
    await tx`update todo_stamps set stamp = ${DEFAULT_TODO_STAMP} where user_id = ${user.id} and stamp = ${key}`;
  });
  return { data: await getCalendar(user.id) };
}

/** 할 일 100% 도장으로 쓸 그림을 고른다. 이미 찍힌 날의 도장은 그대로다. */
export async function setTodoStamp(key: string): Promise<{ error?: string; ok?: number }> {
  const user = await requireUser();
  if (!(await ownsStamp(user.id, key, "todo"))) return { error: "고를 수 없는 그림입니다." };
  await sql`update users set todo_stamp = ${key} where id = ${user.id}`;
  return { ok: Date.now() };
}
