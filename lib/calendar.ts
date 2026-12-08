import "server-only";
import { sql } from "./db";
import {
  DEFAULT_STAMP,
  DEFAULT_TODO_STAMP,
  challengeXp,
  isChallengePeriod,
  isStampKey,
  isTodoStampKey,
  levelOf,
  stampImageId,
  stampImageUrl,
  stampView,
  type CalendarData,
  type Challenge,
  type ChallengeSuccess,
  type StampImage,
  type StampView,
} from "./challenge-shared";

// 이 모듈의 함수들은 권한 확인이 끝난 호출부에서만 쓴다.

const seoulToday = () => sql`(now() at time zone 'Asia/Seoul')::date`;

/** 직접 올린 도장 그림 */
export async function getStampImages(userId: number): Promise<StampImage[]> {
  const rows = await sql<{ id: number; pixel: boolean }[]>`
    select id, pixel from stamp_images where user_id = ${userId} order by id`;
  return rows.map((r) => ({ id: r.id, key: `img:${r.id}`, view: { kind: "img", src: stampImageUrl(r.id), pixel: r.pixel } }));
}

/** 고를 수 있는 그림인지: 기본 그림(챌린지는 도트, todo 면 할 일 도장 그림)이거나 내가 올린 그림 */
export async function ownsStamp(userId: number, key: string, kind: "challenge" | "todo" = "challenge") {
  if (!(kind === "todo" ? isTodoStampKey(key) : isStampKey(key))) return false;
  const id = stampImageId(key);
  if (id === null) return true;
  const [row] = await sql`select 1 from stamp_images where id = ${id} and user_id = ${userId}`;
  return !!row;
}

/**
 * 지금 보이는 할 일이 모두 끝났으면 오늘 칸에 할 일 도장(users.todo_stamp 그림)을 찍는다.
 * 새로 찍었으면 찍힌 그림을, 아니면 null 을 돌려준다.
 * '매일 새로' 계정은 오늘 것만, 아니면 남아 있는 목록 전체로 판단한다(투두 화면에 보이는 것과 같다).
 */
export async function stampTodayIfComplete(userId: number): Promise<StampView | null> {
  const rows = await sql<{ stamp: string }[]>`
    insert into todo_stamps (user_id, day, stamp)
    select ${userId}, ${seoulToday()}, u.todo_stamp
    from users u
    where u.id = ${userId}
      and exists (select 1 from todos t where t.user_id = u.id and (not u.todo_daily or t.day = ${seoulToday()}))
      and not exists (
        select 1 from todos t
        where t.user_id = u.id and (not u.todo_daily or t.day = ${seoulToday()}) and t.done_at is null)
    on conflict do nothing
    returning stamp`;
  if (rows.length === 0) return null;
  return stampView(rows[0].stamp, await getStampImages(userId), DEFAULT_TODO_STAMP);
}

export async function getCalendar(userId: number): Promise<CalendarData> {
  // 날짜는 문자열로 받는다. date 를 JS Date 로 바꾸면 시간대에 따라 하루 밀릴 수 있다.
  const [[{ today }], stamps, challenges, checks, [user], stampImages] = await Promise.all([
    sql<{ today: string }[]>`select ${seoulToday()}::text as today`,
    sql<{ day: string; unseen: boolean; stamp: string | null }[]>`
      select day::text as day, seen_at is null as unseen, stamp
      from todo_stamps where user_id = ${userId} order by day`,
    sql<
      {
        id: number;
        title: string;
        icon: string;
        period: string;
        start_day: string;
        end_day: string;
        goal: number;
        reward: string | null;
        completed_at: Date | null;
        xp: number;
      }[]
    >`
      select id, title, icon, period, start_day::text as start_day, end_day::text as end_day, goal, reward, completed_at, xp
      from challenges where user_id = ${userId} order by id desc`,
    sql<{ challenge_id: number; day: string }[]>`
      select k.challenge_id, k.day::text as day
      from challenge_checks k join challenges c on c.id = k.challenge_id
      where c.user_id = ${userId} order by k.day`,
    sql<{ challenge_xp: number; todo_stamp: string }[]>`select challenge_xp, todo_stamp from users where id = ${userId}`,
    getStampImages(userId),
  ]);
  return {
    today,
    stamps: stamps.map((s) => ({ day: s.day, unseen: s.unseen, stamp: s.stamp ?? DEFAULT_TODO_STAMP })),
    todoStamp: user?.todo_stamp ?? DEFAULT_TODO_STAMP,
    stampImages,
    xp: user?.challenge_xp ?? 0,
    challenges: challenges.map(
      (c): Challenge => ({
        id: c.id,
        title: c.title,
        icon: isStampKey(c.icon) ? c.icon : DEFAULT_STAMP,
        period: isChallengePeriod(c.period) ? c.period : "custom",
        startDay: c.start_day,
        endDay: c.end_day,
        goal: c.goal,
        reward: c.reward,
        checks: checks.filter((k) => k.challenge_id === c.id).map((k) => k.day),
        completedAt: c.completed_at?.toISOString() ?? null,
        xp: c.xp,
      }),
    ),
  };
}

export type CalendarMember = { id: number; username: string; name: string };

/** 캘린더를 서로 구경할 수 있는 회원들 (계정 id 순) */
export async function getCalendarMembers(): Promise<CalendarMember[]> {
  const rows = await sql<{ id: number; username: string; display_name: string }[]>`
    select id, username, display_name from users order by id`;
  return rows.map((r) => ({ id: r.id, username: r.username, name: r.display_name || r.username }));
}

/** 캘린더에서 찍히는 모션을 보여 준 도장을 본 것으로 남긴다 */
export async function markStampsSeen(userId: number) {
  await sql`update todo_stamps set seen_at = now() where user_id = ${userId} and seen_at is null`;
}

/**
 * 챌린지 도장을 찍거나(checked) 뗀다. 기간 안의 오늘까지만 찍을 수 있고, 달성한 챌린지는 바꿀 수 없다.
 * 이번 도장으로 목표에 닿으면 달성으로 남기고 경험치를 더해 success 를 돌려준다.
 * 같은 챌린지의 요청이 겹쳐도 한 번만 달성되도록 챌린지 행을 잠그고 처리한다.
 */
export async function setChallengeCheck(
  userId: number,
  challengeId: number,
  checkDay: string,
  checked: boolean,
): Promise<{ error?: string; checks?: string[]; success?: ChallengeSuccess }> {
  return sql.begin(async (tx) => {
    const [c] = await tx<
      { title: string; goal: number; reward: string | null; completed: boolean; in_range: boolean; future: boolean }[]
    >`
      select title, goal, reward, completed_at is not null as completed,
        ${checkDay}::date between start_day and end_day as in_range,
        ${checkDay}::date > ${seoulToday()} as future
      from challenges where id = ${challengeId} and user_id = ${userId}
      for update`;
    if (!c) return { error: "찾을 수 없는 챌린지입니다." };
    if (c.completed) return { error: "이미 달성한 챌린지입니다." };
    if (!c.in_range) return { error: "챌린지 기간 안의 날에만 도장을 찍을 수 있어요." };
    if (c.future) return { error: "아직 오지 않은 날에는 도장을 찍을 수 없어요." };

    if (checked) {
      await tx`insert into challenge_checks (challenge_id, day) values (${challengeId}, ${checkDay}) on conflict do nothing`;
    } else {
      await tx`delete from challenge_checks where challenge_id = ${challengeId} and day = ${checkDay}`;
    }
    const checks = (
      await tx<{ day: string }[]>`select day::text as day from challenge_checks where challenge_id = ${challengeId} order by day`
    ).map((r) => r.day);
    if (!checked || checks.length < c.goal) return { checks };

    const xp = challengeXp(c.goal);
    const [u] = await tx<{ before: number; after: number }[]>`
      update users set challenge_xp = challenge_xp + ${xp} where id = ${userId}
      returning challenge_xp - ${xp} as before, challenge_xp as after`;
    await tx`update challenges set completed_at = now(), xp = ${xp} where id = ${challengeId}`;
    return {
      checks,
      success: {
        title: c.title,
        reward: c.reward,
        xp,
        levelBefore: levelOf(u.before).level,
        levelAfter: levelOf(u.after).level,
        totalXp: u.after,
      },
    };
  });
}
