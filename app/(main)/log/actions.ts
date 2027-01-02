"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { TransactionSql } from "postgres";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { checkSpace } from "@/lib/spaces";
import { readSecretForm } from "@/lib/secret";
import { HttpError } from "@/lib/http";
import { parseScript, ScriptError } from "@/lib/script-format";
import { saveScript } from "@/lib/scripts";
import { readBgmDraft, saveBgmDraft } from "@/lib/bgm-draft";
import { readThumbForm, saveThumb } from "@/lib/thumbs";
import { LOG_CATEGORY_MAX, normalizeTag } from "@/lib/types";

export type LogFormState = { error?: string };

function parseForm(form: FormData) {
  const date = String(form.get("logDate") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return { error: "날짜를 확인하세요." } as const;
  }
  const title = String(form.get("title") ?? "").trim();
  if (title.length > 100) return { error: "제목은 100자까지 쓸 수 있습니다." } as const;
  const characterIds = [
    ...new Set(
      form
        .getAll("characters")
        .map(String)
        .filter((v) => /^\d{1,9}$/.test(v))
        .map(Number),
    ),
  ].slice(0, 50);
  // 캐릭터마다 스탠딩이 서는 쪽 (side_<id> = left | right). 없으면 null.
  const sides = characterIds.map((id) => {
    const v = form.get(`side_${id}`);
    return v === "left" || v === "right" ? v : null;
  });
  // 배포용: 캐릭터마다 말풍선이 붙는 쪽 (bubble_<id> = left | right). 없으면 null.
  const bubbleSides = characterIds.map((id) => {
    const v = form.get(`bubble_${id}`);
    return v === "left" || v === "right" ? v : null;
  });
  const category = readCategoryName(form.get("category"));
  if (category !== null && category.length > LOG_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG } as const;
  const prev = String(form.get("prevLogId") ?? "");
  const prevLogId = /^\d{1,9}$/.test(prev) ? Number(prev) : null;
  // 화면 방식. personal(통합·개인): 참가자별 개인 대화창 좌우 + 통합 대화 플로팅 창
  const mode = form.get("mode") === "personal" ? "personal" : "unified";
  return { date, title: title || null, characterIds, sides, bubbleSides, category, prevLogId, mode } as const;
}

/** 폼에 고른 스크립트 JSON (없으면 null). 로그를 저장하기 전에 먼저 검사한다. */
async function readScriptForm(form: FormData): Promise<{ source: string | null } | { error: string }> {
  const file = form.get("script");
  if (!(file instanceof File) || file.size === 0) return { source: null };
  const source = await file.text();
  try {
    parseScript(source);
  } catch (e) {
    return { error: `스크립트: ${e instanceof ScriptError ? e.message : "파일을 읽지 못했습니다."}` };
  }
  return { source };
}

/** 로그를 저장한 뒤 스크립트를 올린다. 실패하면 안내 문구 */
async function uploadScript(userId: number, logId: number, source: string | null) {
  if (source === null) return null;
  try {
    await saveScript(userId, logId, source);
    return null;
  } catch (e) {
    if (e instanceof HttpError) return `스크립트를 올리지 못했습니다: ${e.message}`;
    throw e;
  }
}

const CATEGORY_TOO_LONG = `카테고리 이름은 ${LOG_CATEGORY_MAX}자까지 쓸 수 있습니다.`;

/** 카테고리 이름 정리 (태그와 같은 규칙). 비어 있으면 null. */
function readCategoryName(raw: unknown) {
  return normalizeTag(String(raw ?? "")) || null;
}

/** 이름으로 그 게시판의 카테고리 id 를 찾는다. 처음 쓰는 이름이면 만들어 둔다. */
async function categoryId(tx: TransactionSql, spaceId: number, name: string | null): Promise<number | null> {
  if (name === null) return null;
  await tx`insert into log_categories (space_id, name) values (${spaceId}, ${name}) on conflict (space_id, name) do nothing`;
  const [row] = await tx<{ id: number }[]>`select id from log_categories where space_id = ${spaceId} and name = ${name}`;
  return row.id;
}

/**
 * prevLogId 를 logId 의 바로 앞에 이어도 되는지 본다. 새 로그면 logId 는 null.
 * 한 로그 뒤에는 하나만 이어지고, 순서가 돌고 돌지 않아야 한다. 안 되면 안내 문구를 돌려준다.
 */
async function checkPrev(tx: TransactionSql, logId: number | null, prevLogId: number | null): Promise<string | null> {
  if (prevLogId === null) return null;
  if (prevLogId === logId) return "자기 자신을 앞 로그로 고를 수 없습니다.";
  // 같은 로그 뒤에 동시에 잇는 경우를 막도록 앞 로그 줄을 잠근다.
  const [prev] = await tx`select id from logs where id = ${prevLogId} for update`;
  if (!prev) return "앞 로그를 찾을 수 없습니다.";
  const [taken] = await tx<{ title: string | null }[]>`
    select title from logs where prev_log_id = ${prevLogId} ${logId !== null ? tx`and id <> ${logId}` : tx``}`;
  if (taken) return `고른 로그 뒤에는 이미 「${taken.title ?? "무제"}」가 이어져 있습니다.`;
  if (logId === null) return null;
  // 앞 로그에서 거슬러 올라가다 이 로그를 만나면 순서가 돈다.
  const [loop] = await tx`
    with recursive chain(id) as (
      select ${prevLogId}::int
      union all
      select l.prev_log_id from logs l join chain c on l.id = c.id where l.prev_log_id is not null
    )
    select 1 from chain where id = ${logId}`;
  if (loop) return "고른 로그가 이 로그보다 뒤에 이어져 있어 앞에 둘 수 없습니다.";
  return null;
}

/** spaceId: 로그를 만들 게시판 (새 로그 화면이 bind 로 넘긴다) */
export async function createLog(rawSpaceId: number, _prev: LogFormState, form: FormData): Promise<LogFormState> {
  const user = await requireUser();
  const spaceId = await checkSpace("log", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const input = parseForm(form);
  if ("error" in input) return { error: input.error };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const sc = await readScriptForm(form);
  if ("error" in sc) return { error: sc.error };
  const t = await readThumbForm(form, "log", { spaceId });
  if ("error" in t) return { error: t.error };
  // 만들 때 같이 고른 BGM. 로그를 만들기 전에 모두 검사한다.
  const bgm = await readBgmDraft(form);
  if ("error" in bgm) return { error: bgm.error };

  const res = await sql.begin(async (tx) => {
    const error = await checkPrev(tx, null, input.prevLogId);
    if (error) return { error };
    const [log] = await tx<{ id: number }[]>`
      insert into logs (space_id, title, log_date, created_by, prev_log_id, category_id, secret, secret_password, mode)
      values (${spaceId}, ${input.title}, ${input.date}, ${user.id}, ${input.prevLogId}, ${await categoryId(tx, spaceId, input.category)},
        ${s.secret ?? false}, ${s.password ?? null}, ${input.mode})
      returning id`;
    if (input.characterIds.length) {
      await tx`
        insert into log_characters (log_id, character_id, side, bubble_side)
        select ${log.id}, c.id, s.side, s.bubble_side
        from unnest(${input.characterIds}::int[], ${input.sides}::text[], ${input.bubbleSides}::text[]) as s(id, side, bubble_side)
        join characters c on c.id = s.id and c.deleted_at is null`;
    }
    await saveThumb(tx, "log", log.id, t.image);
    return { id: log.id };
  });
  if ("error" in res) return { error: res.error };
  // 로그는 이미 만들어졌으므로 스크립트가 실패해도 로그로 간다 (고치기에서 다시 올리면 된다)
  const scriptError = await uploadScript(user.id, res.id, sc.source);
  if (scriptError) console.error(scriptError);
  // BGM 도 같다 (이미 검사했으니 저장만 한다)
  try {
    await saveBgmDraft(res.id, user.id, bgm.tracks);
  } catch (e) {
    console.error("로그 BGM 을 넣지 못했습니다", e);
  }
  redirect(`/log/${res.id}`);
}

export async function updateLog(logId: number, _prev: LogFormState, form: FormData): Promise<LogFormState> {
  const user = await requireUser();
  if (!Number.isInteger(logId)) return { error: "잘못된 요청입니다." };
  const input = parseForm(form);
  if ("error" in input) return { error: input.error };
  const s = await readSecretForm(form);
  if ("error" in s) return { error: s.error };
  const sc = await readScriptForm(form);
  if ("error" in sc) return { error: sc.error };
  const t = await readThumbForm(form, "log", { postId: logId });
  if ("error" in t) return { error: t.error };

  const error = await sql.begin(async (tx) => {
    const [found] = await tx<{ space_id: number }[]>`select space_id from logs where id = ${logId} for update`;
    if (!found) return "로그를 찾을 수 없습니다.";
    const prevError = await checkPrev(tx, logId, input.prevLogId);
    if (prevError) return prevError;
    await tx`
      update logs set title = ${input.title}, log_date = ${input.date}, prev_log_id = ${input.prevLogId},
        category_id = ${await categoryId(tx, found.space_id, input.category)}, mode = ${input.mode},
        secret = ${s.secret ?? tx`secret`}, secret_password = ${s.password === undefined ? tx`secret_password` : s.password}, updated_at = now()
      where id = ${logId}`;
    // 비밀번호가 바뀌었으면 전에 맞힌 사람도 다시 입력해야 한다
    if (s.password !== undefined) await tx`delete from secret_unlocks where kind = 'log' and post_id = ${logId}`;
    await saveThumb(tx, "log", logId, t.image);
    // 이미 글에 쓰인 캐릭터는 빼더라도 글은 그대로 남는다(작성 권한만 사라짐).
    await tx`delete from log_characters where log_id = ${logId} and character_id <> all(${input.characterIds}::int[])`;
    if (input.characterIds.length) {
      await tx`
        insert into log_characters (log_id, character_id, side, bubble_side)
        select ${logId}, c.id, s.side, s.bubble_side
        from unnest(${input.characterIds}::int[], ${input.sides}::text[], ${input.bubbleSides}::text[]) as s(id, side, bubble_side)
        join characters c on c.id = s.id and c.deleted_at is null
        on conflict (log_id, character_id) do update set side = excluded.side, bubble_side = excluded.bubble_side`;
    }
    return null;
  });
  if (error) return { error };
  // 스크립트는 로그를 만든 사람만 올린다 (saveScript 가 확인한다)
  const scriptError = await uploadScript(user.id, logId, sc.source);
  if (scriptError) return { error: scriptError };
  redirect(`/log/${logId}`);
}

export async function deleteLog(logId: number): Promise<LogFormState> {
  const user = await requireUser();
  if (!Number.isInteger(logId)) return { error: "잘못된 요청입니다." };
  const found = await sql.begin(async (tx) => {
    // 삭제는 만든 사람만 가능
    const [log] = await tx<{ space_id: number; prev_log_id: number | null; next_id: number | null }[]>`
      select l.space_id, l.prev_log_id, (select n.id from logs n where n.prev_log_id = l.id) as next_id
      from logs l where l.id = ${logId} and l.created_by = ${user.id} for update`;
    if (!log) return null;
    await tx`delete from logs where id = ${logId}`;
    // 가운데 로그를 지우면 뒤 로그를 앞 로그에 바로 이어, 순서가 끊기지 않게 한다.
    if (log.prev_log_id !== null && log.next_id !== null) {
      await tx`update logs set prev_log_id = ${log.prev_log_id} where id = ${log.next_id}`;
    }
    return log.space_id;
  });
  if (!found) return { error: "이 로그를 만든 사람만 삭제할 수 있습니다." };
  redirect(`/log?s=${found}`);
}

// ---------- 카테고리 편집 (로그 목록의 + 버튼) ----------
// 로그처럼 누구나 만들고 고칠 수 있다.

export type CategoryState = { error?: string };

export async function addCategory(rawSpaceId: number, name: string): Promise<CategoryState> {
  await requireUser();
  const spaceId = await checkSpace("log", rawSpaceId);
  if (spaceId === null) return { error: "게시판을 찾을 수 없습니다." };
  const n = readCategoryName(name);
  if (n === null) return { error: "이름을 쓰세요." };
  if (n.length > LOG_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG };
  const r = await sql`insert into log_categories (space_id, name) values (${spaceId}, ${n}) on conflict (space_id, name) do nothing`;
  if (r.count === 0) return { error: "같은 이름의 카테고리가 있습니다." };
  refresh();
  return {};
}

export async function renameCategory(id: number, name: string): Promise<CategoryState> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const n = readCategoryName(name);
  if (n === null) return { error: "이름을 쓰세요." };
  if (n.length > LOG_CATEGORY_MAX) return { error: CATEGORY_TOO_LONG };
  const [taken] = await sql`
    select 1 from log_categories where name = ${n} and id <> ${id}
      and space_id = (select space_id from log_categories where id = ${id})`;
  if (taken) return { error: "같은 이름의 카테고리가 있습니다." };
  const r = await sql`update log_categories set name = ${n} where id = ${id}`;
  if (r.count === 0) return { error: "카테고리를 찾을 수 없습니다." };
  refresh();
  return {};
}

/** 지우면 그 카테고리였던 로그는 카테고리 없음으로 남는다. */
export async function deleteCategory(id: number): Promise<CategoryState> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await sql`delete from log_categories where id = ${id}`;
  refresh();
  return {};
}
