"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { AVATAR_MAX_BYTES, PORTRAIT_MAX_BYTES, normalizeTodoCharacter, normalizeTodoGift, sniffImage } from "@/lib/image";
import { stampTodayIfComplete } from "@/lib/calendar";
import type { StampView } from "@/lib/challenge-shared";
import { claimTodoReward, clearStaleTodos, getTodoPartner, isTodoLocked, listTodos, pickTodoLine } from "@/lib/todos";
import {
  TODO_GIFT_NAME_MAX,
  TODO_GIFTS_MAX,
  TODO_IMAGES_MAX,
  TODO_LINE_MAX_LENGTH,
  TODO_LINES_MAX,
  TODO_MAX_LENGTH,
  isTodoParticle,
  isTodoSound,
  type Todo,
  type TodoCharacterLine,
  type TodoReward,
} from "@/lib/types";

export type TodoResult = { error?: string; ok?: number };

const oneLine = (raw: unknown) => String(raw ?? "").replace(/\s+/g, " ").trim();

const LOCKED = "잠금 중에는 할 일을 바꿀 수 없습니다. 100% 를 해내거나 잠금을 풀어 주세요.";

// ---------- 투두 (자기 목록만 고친다) ----------

export async function addTodo(raw: string): Promise<{ error?: string; todo?: Todo }> {
  const user = await requireUser();
  const body = oneLine(raw);
  if (!body) return { error: "할 일을 입력하세요." };
  if (body.length > TODO_MAX_LENGTH) return { error: `할 일은 ${TODO_MAX_LENGTH}자까지 쓸 수 있습니다.` };
  if (await isTodoLocked(user.id)) return { error: LOCKED };
  // 보이는 할 일이 없어 저절로 풀린 잠금(매일 새로에서 날이 바뀐 경우 등)은 깃발이 남아 있다.
  // 지우지 않으면 이번에 추가한 할 일 때문에 다음 추가부터 다시 잠긴 것으로 보인다.
  await sql`update users set todo_locked = false where id = ${user.id} and todo_locked`;
  await clearStaleTodos(user.id);
  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from todos where user_id = ${user.id}`;
  if (count >= 300) return { error: "할 일은 300개까지 둘 수 있습니다." };
  const [todo] = await sql<Todo[]>`
    insert into todos (user_id, body) values (${user.id}, ${body})
    returning id, body, false as done, false as rewarded`;
  return { todo };
}

/**
 * 완료로 바꾸면 내 캐릭터가 말할 대사 하나를 뽑아 준다(내가 쓴 것과 상대가 써 준 것 중에서, 뽑기처럼 하나씩만 보인다).
 * 대사가 없으면 line 은 null 이고 화면이 기본 대사를 쓴다. lastLineId 는 같은 대사가 연달아 나오지 않게 빼 둘 것.
 * 잠근 목록이 이걸로 100% 가 됐으면 대신 reward(선물 + 100% 대사)를 돌려주고 잠금이 풀린다.
 * 목록이 100% 가 되어 오늘 캘린더에 도장이 처음 찍혔으면 stamped 에 찍힌 그림이 온다.
 */
export async function setTodoDone(
  id: number,
  done: boolean,
  lastLineId: number | null = null,
): Promise<{ error?: string; line?: TodoCharacterLine | null; reward?: TodoReward; stamped?: StampView | null }> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const r = await sql`
    update todos set done_at = ${done ? sql`coalesce(done_at, now())` : sql`null`}
    where id = ${id} and user_id = ${user.id}`;
  if (r.count === 0) return { error: "고칠 수 없는 할 일입니다." };
  if (!done) return {};
  // 목록이 100% 가 되면 오늘 캘린더에 할 일 도장이 찍힌다. 처음 찍혔을 때만 stamped.
  const [reward, stamped] = await Promise.all([claimTodoReward(user.id), stampTodayIfComplete(user.id)]);
  if (reward) return { reward, stamped };
  return { line: await pickTodoLine(user.id, Number.isInteger(lastLineId) ? lastLineId : null), stamped };
}

export async function deleteTodo(id: number): Promise<TodoResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  if (await isTodoLocked(user.id)) return { error: LOCKED };
  await sql`delete from todos where id = ${id} and user_id = ${user.id}`;
  return { ok: Date.now() };
}

export async function clearDoneTodos(): Promise<TodoResult> {
  const user = await requireUser();
  if (await isTodoLocked(user.id)) return { error: LOCKED };
  await sql`delete from todos where user_id = ${user.id} and done_at is not null`;
  return { ok: Date.now() };
}

/**
 * 목록을 잠근다. 할 일이 있고, 아직 100% 가 아니고, 지난 보상 회차의 할 일이 남아 있지 않아야 한다.
 */
export async function lockTodos(): Promise<TodoResult> {
  const user = await requireUser();
  await clearStaleTodos(user.id);
  const todos = await listTodos(user.id);
  if (todos.length === 0) return { error: "할 일을 먼저 추가하세요." };
  if (todos.some((t) => t.rewarded)) return { error: "선물을 받은 목록을 모두 지워야 다시 잠글 수 있습니다." };
  if (todos.every((t) => t.done)) return { error: "이미 다 끝낸 목록은 잠글 수 없습니다." };
  await sql`update users set todo_locked = true where id = ${user.id}`;
  return { ok: Date.now() };
}

/** 100% 전에 스스로 푼다. 이번 회차의 선물은 없다. */
export async function unlockTodos(): Promise<TodoResult> {
  const user = await requireUser();
  await sql`update users set todo_locked = false where id = ${user.id}`;
  return { ok: Date.now() };
}

/** 날마다 새로 시작할지 고른다. 바뀐 뒤 보이는 목록을 돌려준다. */
export async function setTodoDaily(daily: boolean): Promise<{ error?: string; todos: Todo[] }> {
  const user = await requireUser();
  if (await isTodoLocked(user.id)) return { error: LOCKED, todos: await listTodos(user.id) };
  // 계속 두기로 바꿀 때 숨어 있던 지난 날 것이 다시 나오지 않도록, 바꾸기 전에 먼저 지운다.
  await clearStaleTodos(user.id);
  await sql`update users set todo_daily = ${daily === true} where id = ${user.id}`;
  return { todos: await listTodos(user.id) };
}

// ---------- 캐릭터 이미지 ----------
// 큰 이미지 여러 장을 한 번에 보내면 요청 크기 제한에 걸리므로, 한 장씩 따로 올린다.

async function readImage(form: FormData) {
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "이미지를 고르세요." };
  if (file.size > PORTRAIT_MAX_BYTES) return { error: `이미지는 ${PORTRAIT_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    return { image: await normalizeTodoCharacter(raw) };
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
}

/** id 가 있으면 그 이미지를 바꾸고, 없으면 새로 추가한다. */
export async function saveTodoImage(form: FormData): Promise<TodoResult> {
  const user = await requireUser();
  const rawId = String(form.get("id") ?? "");
  if (rawId && !/^\d{1,9}$/.test(rawId)) return { error: "잘못된 요청입니다." };
  const r = await readImage(form);
  if ("error" in r) return { error: r.error };

  if (rawId) {
    const res = await sql`
      update todo_character_images set image = ${r.image.data}, updated_at = now()
      where id = ${Number(rawId)} and user_id = ${user.id}`;
    if (res.count === 0) return { error: "바꿀 수 없는 이미지입니다." };
  } else {
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from todo_character_images where user_id = ${user.id}`;
    if (count >= TODO_IMAGES_MAX) return { error: `이미지는 ${TODO_IMAGES_MAX}장까지 등록할 수 있습니다.` };
    await sql`insert into todo_character_images (user_id, image) values (${user.id}, ${r.image.data})`;
  }
  refresh();
  return { ok: Date.now() };
}

export async function deleteTodoImage(id: number): Promise<TodoResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from todo_character_images where id = ${id} and user_id = ${user.id}`;
  refresh();
  return { ok: Date.now() };
}

// ---------- 캐릭터 대사 ----------

function readLine(raw: unknown) {
  const body = oneLine(raw);
  if (!body) return { error: "대사를 입력하세요." };
  if (body.length > TODO_LINE_MAX_LENGTH) return { error: `대사는 ${TODO_LINE_MAX_LENGTH}자까지 쓸 수 있습니다.` };
  return { body };
}

// 대사는 내 캐릭터에게도, 상대 캐릭터에게도 쓸 수 있다. 고치고 지우는 건 내가 쓴 대사만.

/**
 * target 이 "mine" 이면 내 캐릭터, "partner" 면 상대 캐릭터에게 쓴다.
 * finish(100% 한정 대사)는 상대 캐릭터에게만 쓸 수 있다.
 */
export async function addTodoLine(target: "mine" | "partner", raw: string, finish = false): Promise<TodoResult> {
  const user = await requireUser();
  if (finish && target !== "partner") return { error: "100% 대사는 상대 캐릭터에게만 쓸 수 있습니다." };
  let characterId = user.id;
  if (target === "partner") {
    const partner = await getTodoPartner(user.id);
    if (!partner) return { error: "대사를 써 줄 상대가 없습니다." };
    characterId = partner.id;
  } else if (target !== "mine") return { error: "잘못된 요청입니다." };
  const l = readLine(raw);
  if ("error" in l) return { error: l.error };
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from todo_character_lines
    where user_id = ${characterId} and author_id = ${user.id} and finish = ${finish === true}`;
  if (count >= TODO_LINES_MAX) return { error: `대사는 ${TODO_LINES_MAX}개까지 등록할 수 있습니다.` };
  await sql`
    insert into todo_character_lines (user_id, author_id, body, finish)
    values (${characterId}, ${user.id}, ${l.body}, ${finish === true})`;
  refresh();
  return { ok: Date.now() };
}

export async function updateTodoLine(id: number, raw: string): Promise<TodoResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const l = readLine(raw);
  if ("error" in l) return { error: l.error };
  const r = await sql`update todo_character_lines set body = ${l.body} where id = ${id} and author_id = ${user.id}`;
  if (r.count === 0) return { error: "고칠 수 없는 대사입니다." };
  refresh();
  return { ok: Date.now() };
}

export async function deleteTodoLine(id: number): Promise<TodoResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from todo_character_lines where id = ${id} and author_id = ${user.id}`;
  refresh();
  return { ok: Date.now() };
}

// ---------- 선물 (상대 캐릭터에게 준비해 둔다) ----------

export async function addTodoGift(form: FormData): Promise<TodoResult> {
  const user = await requireUser();
  const partner = await getTodoPartner(user.id);
  if (!partner) return { error: "선물을 줄 상대가 없습니다." };
  const name = oneLine(form.get("name"));
  if (!name) return { error: "선물 이름을 입력하세요." };
  if (name.length > TODO_GIFT_NAME_MAX) return { error: `선물 이름은 ${TODO_GIFT_NAME_MAX}자까지 쓸 수 있습니다.` };
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "선물 이미지를 고르세요." };
  if (file.size > AVATAR_MAX_BYTES) return { error: `이미지는 ${AVATAR_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  let image: Buffer;
  try {
    image = (await normalizeTodoGift(raw)).data;
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from todo_gifts where user_id = ${partner.id} and author_id = ${user.id}`;
  if (count >= TODO_GIFTS_MAX) return { error: `선물은 ${TODO_GIFTS_MAX}개까지 준비할 수 있습니다.` };
  await sql`insert into todo_gifts (user_id, author_id, name, image) values (${partner.id}, ${user.id}, ${name}, ${image})`;
  refresh();
  return { ok: Date.now() };
}

/** 준비해 둔 선물을 지운다. 이미 받은 선물 기록은 그대로 남는다. */
export async function deleteTodoGift(id: number): Promise<TodoResult> {
  const user = await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from todo_gifts where id = ${id} and author_id = ${user.id}`;
  refresh();
  return { ok: Date.now() };
}

// ---------- 캐릭터 소리 ----------

export async function setTodoSound(sound: string): Promise<TodoResult> {
  const user = await requireUser();
  if (!isTodoSound(sound)) return { error: "고를 수 없는 소리입니다." };
  await sql`update users set todo_sound = ${sound} where id = ${user.id}`;
  refresh();
  return { ok: Date.now() };
}

// ---------- 캐릭터 파티클 ----------

export async function setTodoParticle(particle: string): Promise<TodoResult> {
  const user = await requireUser();
  if (!isTodoParticle(particle)) return { error: "고를 수 없는 파티클입니다." };
  await sql`update users set todo_particle = ${particle} where id = ${user.id}`;
  refresh();
  return { ok: Date.now() };
}
