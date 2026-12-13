import "server-only";
import { randomInt } from "node:crypto";
import type { TransactionSql } from "postgres";
import { sql } from "./db";
import { HttpError } from "./http";
import { lockLog } from "./log-lock";
import { notifyMeta } from "./realtime";
import {
  keywordsOf,
  normalizeKeyword,
  parseScript,
  scriptGuideBody,
  scriptGuideTitle,
  ScriptError,
  type Script,
  type ScriptLine,
} from "./script-format";
import { HANDOUTS_MAX, type PostScript, type ScriptReply } from "./types";

// 로그 스크립트: 로그를 만든 사람만 올리고 고친다. 채팅 글에 "[@키워드]" 가 들어 있으면 (문장 가운데도) 정해진 문장이 그 글에 붙는다.
// - 차례(sequence)는 방 전체가 함께 넘긴다 (log_scripts.state, 로그 쓰기 잠금 안에서 바꾼다).
// - 올리면 사용법 핸드아웃(guide)을 바로 공개해 넣고, handouts 는 아무에게도 보이지 않게(sealed) 넣어 둔다.
//   sealed 는 created_by 가 null 이고 published_at 도 null 이라 올린 사람에게도 보이지 않는다(lib/handouts.ts visibleTo).
//   스크립트의 reveal 조건을 채우면 공개되어, 보고 있는 모두에게 팝업으로 뜬다.

/**
 * 진행. "<항목 번호>": 지금까지 나온 줄 수(차례). together 항목은 "w<항목 번호>": 이번 차례에 이미 부른 사람 id 들.
 */
type State = Record<string, number | number[]>;
const callsOf = (state: State, index: number) => (typeof state[index] === "number" ? (state[index] as number) : 0);
const waitingOf = (state: State, index: number) => (Array.isArray(state[`w${index}`]) ? (state[`w${index}`] as number[]) : []);

/** 스크립트에 함께 답하는 참가자: 이 로그에 캐릭터를 올린 회원들 (부른 사람이 그 밖이면 그 사람도 센다) */
async function participants(tx: TransactionSql, logId: number, userId: number) {
  const rows = await tx<{ owner_id: number }[]>`
    select distinct c.owner_id from log_characters lc join characters c on c.id = lc.character_id
    where lc.log_id = ${logId} and c.deleted_at is null`;
  return new Set([...rows.map((r) => r.owner_id), userId]);
}

/** 로그를 만든 사람인지 확인하고 그 로그를 잠근다 */
async function ownLog(tx: TransactionSql, userId: number, logId: number) {
  const [log] = await tx<{ created_by: number | null }[]>`select created_by from logs where id = ${logId} for update`;
  if (!log) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  if (log.created_by !== userId) throw new HttpError(403, "로그를 만든 사람만 스크립트를 다룰 수 있습니다.");
  await lockLog(tx, logId);
}

export type ScriptInfo = {
  name: string;
  updatedAt: string;
  entries: {
    keys: string[];
    mode: "sequence" | "random";
    secret: boolean;
    together: boolean;
    lines: number;
    calls: number;
    /** together: 이번 차례에 이미 답한 사람 수 */
    waiting: number;
  }[];
  fallback: number;
  handouts: { key: string; title: string; revealed: boolean }[];
  /** 올린 스크립트 (받기용, 보기 좋게 다시 쓴 JSON) */
  source: string;
};

/** 스크립트 관리 화면용. 로그를 만든 사람만 본다 (숨은 핸드아웃 제목이 있으므로). 없으면 null. */
export async function getScriptInfo(userId: number, logId: number): Promise<ScriptInfo | null> {
  const [row] = await sql<{ created_by: number | null; name: string; data: Script; state: State; updated_at: Date }[]>`
    select l.created_by, s.name, s.data, s.state, s.updated_at
    from logs l left join log_scripts s on s.log_id = l.id
    where l.id = ${logId}`;
  if (!row) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  if (row.created_by !== userId) throw new HttpError(403, "로그를 만든 사람만 스크립트를 볼 수 있습니다.");
  if (!row.data) return null;
  const opened = await sql<{ script_key: string }[]>`
    select script_key from log_handouts
    where log_id = ${logId} and script_role = 'sealed' and published_at is not null`;
  const revealed = new Set(opened.map((r) => r.script_key));
  const s = row.data;
  return {
    name: row.name,
    updatedAt: row.updated_at.toISOString(),
    entries: s.entries.map((e, i) => ({
      keys: e.keys,
      mode: e.mode,
      secret: e.secret,
      together: !!e.together,
      lines: e.lines.length,
      calls: callsOf(row.state, i),
      waiting: waitingOf(row.state, i).length,
    })),
    fallback: s.fallback.length,
    handouts: s.handouts.map((h) => ({ key: h.key, title: h.title, revealed: revealed.has(h.key) })),
    source: JSON.stringify(s, null, 2),
  };
}

/**
 * 스크립트를 올린다 (있으면 바꾼다). 진행은 처음으로 돌아가고, 사용법 핸드아웃과 아직 공개되지 않은 숨은 핸드아웃은 새로 넣는다.
 * 이미 공개된 숨은 핸드아웃은 로그의 기록이므로 남기고, 같은 key 는 다시 숨겨 넣지 않는다.
 */
export async function saveScript(userId: number, logId: number, source: string) {
  let script: Script;
  try {
    script = parseScript(source);
  } catch (e) {
    if (e instanceof ScriptError) throw new HttpError(400, e.message);
    throw e;
  }
  await sql.begin(async (tx) => {
    await ownLog(tx, userId, logId);
    await tx`delete from log_handouts where log_id = ${logId} and script_role = 'guide'`;
    await tx`delete from log_handouts where log_id = ${logId} and script_role = 'sealed' and published_at is null`;
    const opened = await tx<{ script_key: string }[]>`
      select script_key from log_handouts where log_id = ${logId} and script_role = 'sealed'`;
    const keep = new Set(opened.map((r) => r.script_key));
    const sealed = script.handouts.filter((h) => !keep.has(h.key));

    // 사용법은 개수에 세지 않는다: 핸드아웃이 꽉 차 있어도 사용법 때문에 올리기가 막히지 않게
    const [{ count }] = await tx<{ count: number }[]>`select count(*)::int as count from log_handouts where log_id = ${logId}`;
    if (count + sealed.length > HANDOUTS_MAX) {
      throw new HttpError(400, `핸드아웃은 로그마다 ${HANDOUTS_MAX}개까지입니다. (지금 ${count}개 + 숨은 핸드아웃 ${sealed.length}개)`);
    }

    await tx`
      insert into log_scripts (log_id, name, data, state, created_by, updated_at)
      values (${logId}, ${script.name}, ${tx.json(script)}, '{}', ${userId}, now())
      on conflict (log_id) do update
        set name = excluded.name, data = excluded.data, state = '{}', created_by = excluded.created_by, updated_at = now()`;
    // 사용법 핸드아웃은 올릴 때마다 언제나 새로 써서 바로 모두에게 공개한다.
    // 명령어([@키워드]) 안내가 늘 들어 있도록 숨기기·수정·삭제는 막는다 (lib/handouts.ts notGuide).
    await tx`
      insert into log_handouts (log_id, title, body, created_by, published_at, script_role)
      values (${logId}, ${scriptGuideTitle(script)}, ${scriptGuideBody(script)}, ${userId}, now(), 'guide')`;
    for (const h of sealed) {
      await tx`
        insert into log_handouts (log_id, title, body, created_by, published_at, script_role, script_key)
        values (${logId}, ${h.title}, ${h.body}, null, null, 'sealed', ${h.key})`;
    }
  });
  await notifyMeta(logId, "handouts");
}

/** 스크립트를 지운다. 사용법 핸드아웃과 아직 공개되지 않은 숨은 핸드아웃도 같이 지운다. */
export async function deleteScript(userId: number, logId: number) {
  await sql.begin(async (tx) => {
    await ownLog(tx, userId, logId);
    await tx`delete from log_scripts where log_id = ${logId}`;
    await tx`
      delete from log_handouts
      where log_id = ${logId} and (script_role = 'guide' or (script_role = 'sealed' and published_at is null))`;
  });
  await notifyMeta(logId, "handouts");
}

/** 진행을 처음으로: 차례를 되돌리고, 공개된 숨은 핸드아웃을 다시 숨긴다. (이미 나온 채팅 글은 그대로) */
export async function resetScript(userId: number, logId: number) {
  await sql.begin(async (tx) => {
    await ownLog(tx, userId, logId);
    const [row] = await tx`update log_scripts set state = '{}' where log_id = ${logId} returning log_id`;
    if (!row) throw new HttpError(404, "스크립트가 없습니다.");
    await tx`
      delete from log_handout_reads
      where handout_id in (select id from log_handouts where log_id = ${logId} and script_role = 'sealed')`;
    await tx`update log_handouts set published_at = null where log_id = ${logId} and script_role = 'sealed'`;
  });
  await notifyMeta(logId, "handouts");
}

/**
 * 글 쓰기 트랜잭션 안(로그 잠금 뒤)에서 부른다. 본문 속 "[@키워드]" 를 나온 차례대로 하나씩 대답한다 (문장 가운데도 된다).
 * 키워드마다 다음 줄을 골라 진행을 넘기고, 걸린 숨은 핸드아웃을 공개한다. 스크립트에 없는 키워드는 기본 대답이 있으면 그것,
 * 없으면 건너뛴다. 대답이 하나도 없으면 null (보통 글로 남는다).
 * revealed 가 있으면 커밋 뒤 notifyMeta(logId, "handouts") 를 불러야 한다.
 */
export async function resolveScript(tx: TransactionSql, logId: number, userId: number, body: string): Promise<PostScript | null> {
  const called = keywordsOf(body);
  if (called.length === 0) return null;
  const [row] = await tx<{ data: Script; state: State }[]>`select data, state from log_scripts where log_id = ${logId}`;
  if (!row) return null;
  const s = row.data;
  // 같은 글에서 같은 키워드를 두 번 부르면 두 번 넘어간다
  const state: State = { ...row.state };
  const changed: State = {};
  let members: Set<number> | null = null;
  const reveal: string[] = [];
  const replies: ScriptReply[] = [];

  for (const { key, raw } of called) {
    const index = s.entries.findIndex((e) => e.keys.some((k) => normalizeKeyword(k) === key));
    let line: ScriptLine;
    if (index >= 0) {
      const entry = s.entries[index];
      const calls = callsOf(state, index);
      if (entry.together) {
        // 모두 한 번씩 불러야 다음 줄. 아직이면 몇 명이 답했는지만 알린다.
        members ??= await participants(tx, logId, userId);
        const done = new Set(waitingOf(state, index).filter((id) => members!.has(id)));
        const already = done.has(userId);
        done.add(userId);
        if (done.size < members.size) {
          state[`w${index}`] = changed[`w${index}`] = [...done];
          const total = members.size;
          replies.push({
            keyword: raw,
            fallback: false,
            text: already
              ? `이미 답했습니다. 다른 사람의 답을 기다립니다. (${done.size}/${total})`
              : `다른 사람의 답을 기다립니다. (${done.size}/${total})`,
            waiting: { done: done.size, total },
          });
          continue;
        }
        // 마지막 사람이 답했다: 다음 줄을 내고 이번 차례를 비운다
        state[`w${index}`] = changed[`w${index}`] = [];
      }
      if (entry.mode === "random") line = entry.lines[randomInt(entry.lines.length)];
      else {
        const n = entry.lines.length;
        line = entry.lines[calls < n ? calls : entry.end === "loop" ? calls % n : n - 1];
      }
      if (calls === 0) reveal.push(...entry.reveal);
      state[index] = changed[index] = calls + 1;
    } else if (s.fallback.length) {
      line = s.fallback[randomInt(s.fallback.length)];
    } else {
      continue;
    }
    reveal.push(...line.reveal);
    replies.push({ keyword: raw, fallback: index < 0, text: line.text });
  }
  if (replies.length === 0) return null;

  if (Object.keys(changed).length) {
    await tx`update log_scripts set state = state || ${tx.json(changed)} where log_id = ${logId}`;
  }
  const opened = reveal.length
    ? await tx<{ title: string }[]>`
        update log_handouts set published_at = now(), updated_at = now()
        where log_id = ${logId} and script_role = 'sealed' and published_at is null and script_key in ${tx([...new Set(reveal)])}
        returning title`
    : [];

  return { name: s.name, replies, revealed: opened.map((r) => r.title) };
}
