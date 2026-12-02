import "server-only";
import { sql } from "./db";
import {
  DEFAULT_TODO_PARTICLE,
  isTodoParticle,
  isTodoSound,
  todoImageUrl,
  type Todo,
  type TodoCharacterImage,
  type TodoCharacterLine,
  type TodoColumn,
  type TodoGift,
  type TodoParticle,
  type TodoReceivedGift,
  type TodoReward,
  type TodoSound,
} from "./types";

// 이 모듈의 함수들은 권한 확인이 끝난 호출부에서만 쓴다.

/** 서울 기준 오늘. todos.day 의 기본값과 같은 식이다. */
const today = () => sql`(now() at time zone 'Asia/Seoul')::date`;

/** 100% 한정 대사를 하나도 준비해 두지 않았을 때 */
const DEFAULT_FINISH_LINE = "전부 해냈네! 정말 대단해!";

/** '매일 새로' 계정의 지난 날 투두를 지운다. */
export async function clearStaleTodos(userId: number) {
  await sql`
    delete from todos t using users u
    where t.user_id = ${userId} and u.id = t.user_id and u.todo_daily and t.day < ${today()}`;
}

/** 지금 보이는 할 일만 (매일 새로면 오늘 것만) */
const visible = () => sql`(not u.todo_daily or t.day = ${today()})`;

export async function listTodos(userId: number): Promise<Todo[]> {
  return sql<Todo[]>`
    select t.id, t.body, t.done_at is not null as done, t.rewarded_at is not null as rewarded
    from todos t join users u on u.id = t.user_id
    where t.user_id = ${userId} and ${visible()}
    order by t.id`;
}

/**
 * 잠금 중인지. 보이는 할 일이 하나도 없으면(매일 새로에서 날이 바뀐 경우 등) 잠금은 저절로 풀린 것으로 본다.
 */
export async function isTodoLocked(userId: number) {
  const [row] = await sql<{ locked: boolean }[]>`
    select u.todo_locked and exists(select 1 from todos t where t.user_id = u.id and ${visible()}) as locked
    from users u where u.id = ${userId}`;
  return !!row?.locked;
}

function receivedGift(r: { id: number; name: string | null; has_image: boolean; received_at: Date }): TodoReceivedGift {
  return {
    id: r.id,
    name: r.name,
    imageUrl: r.has_image ? `/api/todo/received/${r.id}` : null,
    receivedAt: r.received_at.toISOString(),
  };
}

/**
 * 두 사람의 칸. 먼저 만든 두 계정만 계정 id 순서로 왼쪽부터 놓는다.
 * 계정이 더 생겨도(테스트 계정 등) 화면은 두 칸 그대로다.
 */
export async function getTodoColumns(): Promise<TodoColumn[]> {
  // 대사·준비된 선물은 보내지 않는다. 할 일을 끝낼 때 서버에서 하나씩 뽑아 준다.
  const [users, todos, images, gifts] = await Promise.all([
    sql<{ id: number; display_name: string; todo_daily: boolean; todo_sound: string; todo_particle: string; todo_locked: boolean }[]>`
      select id, display_name, todo_daily, todo_sound, todo_particle, todo_locked from users order by id limit 2`,
    sql<(Todo & { user_id: number })[]>`
      select t.id, t.user_id, t.body, t.done_at is not null as done, t.rewarded_at is not null as rewarded
      from todos t join users u on u.id = t.user_id
      where ${visible()}
      order by t.id`,
    sql<{ id: number; user_id: number; updated_at: Date }[]>`
      select id, user_id, updated_at from todo_character_images order by id`,
    sql<{ id: number; user_id: number; name: string | null; has_image: boolean; received_at: Date }[]>`
      select id, user_id, name, image is not null as has_image, received_at
      from todo_received_gifts order by id desc`,
  ]);
  return users.map((u) => {
    const mine = todos.filter((t) => t.user_id === u.id).map(({ id, body, done, rewarded }) => ({ id, body, done, rewarded }));
    return {
      userId: u.id,
      name: u.display_name,
      daily: u.todo_daily,
      todos: mine,
      locked: u.todo_locked && mine.length > 0,
      gifts: gifts.filter((g) => g.user_id === u.id).map(receivedGift),
      images: images.filter((i) => i.user_id === u.id).map((i) => ({ id: i.id, url: todoImageUrl(i.id, i.updated_at) })),
      sound: isTodoSound(u.todo_sound) ? u.todo_sound : "random",
      particle: isTodoParticle(u.todo_particle) ? u.todo_particle : DEFAULT_TODO_PARTICLE,
    };
  });
}

/**
 * 투두를 같이 쓰는 상대(먼저 만든 두 계정 중 다른 한 명). 내가 그 둘에 들지 않으면 null.
 * 일반 대사는 주인과 상대 모두 쓸 수 있고 각자 자기가 쓴 것(author_id)만 본다.
 * 선물과 100% 대사는 상대만 준비하고, 주인은 받기 전까지 볼 수 없다.
 */
export async function getTodoPartner(userId: number): Promise<{ id: number; name: string } | null> {
  const pair = await sql<{ id: number; display_name: string }[]>`select id, display_name from users order by id limit 2`;
  if (!pair.some((u) => u.id === userId)) return null;
  const p = pair.find((u) => u.id !== userId);
  return p ? { id: p.id, name: p.display_name } : null;
}

type PartnerSide = { name: string; lines: TodoCharacterLine[]; finishLines: TodoCharacterLine[]; gifts: TodoGift[] };

/** 내 캐릭터 편집 화면: 내 이미지·소리·파티클 + 내가 쓴 대사 + 내가 상대에게 준비한 선물·100% 대사 */
export async function getTodoCharacter(userId: number): Promise<{
  images: TodoCharacterImage[];
  sound: TodoSound;
  particle: TodoParticle;
  lines: TodoCharacterLine[];
  partner: PartnerSide | null;
}> {
  const [images, [user], partner] = await Promise.all([
    sql<{ id: number; updated_at: Date }[]>`
      select id, updated_at from todo_character_images where user_id = ${userId} order by id`,
    sql<{ todo_sound: string; todo_particle: string }[]>`select todo_sound, todo_particle from users where id = ${userId}`,
    getTodoPartner(userId),
  ]);
  // 내가 쓴 것만 가져온다. 상대가 내 캐릭터에게 써 준 대사·선물은 여기에 오지 않는다.
  const [written, gifts] = await Promise.all([
    sql<(TodoCharacterLine & { user_id: number; finish: boolean })[]>`
      select id, user_id, body, finish from todo_character_lines where author_id = ${userId} order by id`,
    sql<{ id: number; name: string }[]>`
      select id, name from todo_gifts where author_id = ${userId} and user_id = ${partner?.id ?? 0} order by id`,
  ]);
  const linesOf = (characterId: number, finish: boolean) =>
    written.filter((l) => l.user_id === characterId && l.finish === finish).map(({ id, body }) => ({ id, body }));
  return {
    images: images.map((i) => ({ id: i.id, url: todoImageUrl(i.id, i.updated_at) })),
    sound: user && isTodoSound(user.todo_sound) ? user.todo_sound : "random",
    particle: user && isTodoParticle(user.todo_particle) ? user.todo_particle : DEFAULT_TODO_PARTICLE,
    lines: linesOf(userId, false),
    partner: partner && {
      name: partner.name,
      lines: linesOf(partner.id, false),
      finishLines: linesOf(partner.id, true),
      gifts: gifts.map((g) => ({ id: g.id, name: g.name, imageUrl: `/api/todo/gifts/${g.id}` })),
    },
  };
}

/** 내 캐릭터 일반 대사(내가 쓴 것 + 상대가 써 준 것) 중 하나를 뽑는다. 둘 이상이면 직전 것은 빼고. 없으면 null. */
export async function pickTodoLine(userId: number, lastId: number | null): Promise<TodoCharacterLine | null> {
  const [line] = await sql<TodoCharacterLine[]>`
    select id, body from todo_character_lines
    where user_id = ${userId} and not finish
    order by (id = ${lastId ?? 0}), random()
    limit 1`;
  return line ?? null;
}

/**
 * 잠근 목록이 방금 100% 가 됐으면 보상을 준다: 상대가 준비한 선물 하나와 100% 대사 하나를 뽑고,
 * 그 회차의 할 일에 rewarded_at 을 남긴 뒤 잠금을 푼다. 조건이 아니면 null.
 * 같은 사용자의 요청이 겹쳐도 한 번만 주도록 사용자 행을 잠그고 처리한다.
 */
export async function claimTodoReward(userId: number): Promise<TodoReward | null> {
  return sql.begin(async (tx) => {
    const [u] = await tx<{ todo_locked: boolean; todo_daily: boolean }[]>`
      select todo_locked, todo_daily from users where id = ${userId} for update`;
    if (!u?.todo_locked) return null;
    const dayFilter = u.todo_daily ? tx`and t.day = ${today()}` : tx``;
    const [state] = await tx<{ total: number; done: number }[]>`
      select count(*)::int as total, count(t.done_at)::int as done
      from todos t where t.user_id = ${userId} ${dayFilter}`;
    if (!state || state.total === 0 || state.done < state.total) return null;

    await tx`update todos t set rewarded_at = now() where t.user_id = ${userId} ${dayFilter}`;
    await tx`update users set todo_locked = false where id = ${userId}`;

    const [gift] = await tx<{ name: string; image: Buffer }[]>`
      select name, image from todo_gifts where user_id = ${userId} order by random() limit 1`;
    const [line] = await tx<{ body: string }[]>`
      select body from todo_character_lines where user_id = ${userId} and finish order by random() limit 1`;
    const [row] = await tx<{ id: number; name: string | null; has_image: boolean; received_at: Date }[]>`
      insert into todo_received_gifts (user_id, name, image)
      values (${userId}, ${gift?.name ?? null}, ${gift?.image ?? null})
      returning id, name, image is not null as has_image, received_at`;
    return { line: line?.body ?? DEFAULT_FINISH_LINE, gift: receivedGift(row) };
  });
}
