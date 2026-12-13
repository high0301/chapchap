import "server-only";
import { cache } from "react";
import { sql } from "./db";
import type { BgmScope, BgmTrack } from "./bgm-shared";

type Row = { id: number; kind: "file" | "youtube"; title: string; youtube_id: string | null; version: number };

// 모듈을 읽을 때 sql`` 을 부르면 그 자리에서 DB 연결을 만들어, DATABASE_URL 이 없는 빌드가 실패한다. 쿼리할 때 만든다.
const columns = () => sql`id, kind, title, youtube_id, floor(extract(epoch from updated_at) * 1000)::bigint as version`;
const toTrack = (r: Row): BgmTrack => ({ id: r.id, kind: r.kind, title: r.title, youtubeId: r.youtube_id, version: r.version });

/** 이 곳의 곡만 고르는 조건 */
function where(scope: BgmScope) {
  if (scope.kind === "log") return sql`log_id = ${scope.id}`;
  if (scope.kind === "character") return sql`character_id = ${scope.id}`;
  return sql`log_id is null and character_id is null`;
}

/** 재생 목록 (오디오 데이터는 읽지 않는다) */
export async function listBgm(scope: BgmScope): Promise<BgmTrack[]> {
  const rows = await sql<Row[]>`select ${columns()} from bgm_tracks where ${where(scope)} order by sort, id`;
  return rows.map(toTrack);
}

/** 사이트 전체 BGM (요청마다 한 번 읽는다) */
export const listBgmTracks = cache(() => listBgm({ kind: "site" }));

/** 여러 캐릭터의 BGM 을 캐릭터별로 */
export async function listCharacterBgm(characterIds: number[]): Promise<Record<number, BgmTrack[]>> {
  if (characterIds.length === 0) return {};
  const rows = await sql<(Row & { character_id: number })[]>`
    select ${columns()}, character_id from bgm_tracks
    where character_id = any(${characterIds}::int[]) order by sort, id`;
  const out: Record<number, BgmTrack[]> = {};
  for (const r of rows) (out[r.character_id] ??= []).push(toTrack(r));
  return out;
}

/** 이 곳의 BGM 을 고칠 수 있는지: 사이트는 회원 누구나, 로그는 만든 사람, 캐릭터는 주인 (지운 캐릭터 제외) */
export async function canEditBgm(scope: BgmScope, userId: number) {
  if (scope.kind === "site") return true;
  const [row] =
    scope.kind === "log"
      ? await sql`select 1 from logs where id = ${scope.id} and created_by = ${userId}`
      : await sql`select 1 from characters where id = ${scope.id} and owner_id = ${userId} and deleted_at is null`;
  return !!row;
}

export async function countBgm(scope: BgmScope) {
  const [r] = await sql<{ n: number }[]>`select count(*)::int as n from bgm_tracks where ${where(scope)}`;
  return r.n;
}

function owner(scope: BgmScope) {
  return {
    log: scope.kind === "log" ? scope.id : null,
    character: scope.kind === "character" ? scope.id : null,
  };
}

export async function addBgmFile(scope: BgmScope, input: { title: string; audio: Buffer; mime: string; userId: number }) {
  const o = owner(scope);
  await sql`
    insert into bgm_tracks (kind, title, audio, mime, sort, created_by, log_id, character_id)
    values ('file', ${input.title}, ${input.audio}, ${input.mime},
      (select coalesce(max(sort), 0) + 1 from bgm_tracks where ${where(scope)}), ${input.userId}, ${o.log}, ${o.character})`;
}

export async function addBgmYoutube(scope: BgmScope, input: { title: string; youtubeId: string; userId: number }) {
  const o = owner(scope);
  await sql`
    insert into bgm_tracks (kind, title, youtube_id, sort, created_by, log_id, character_id)
    values ('youtube', ${input.title}, ${input.youtubeId},
      (select coalesce(max(sort), 0) + 1 from bgm_tracks where ${where(scope)}), ${input.userId}, ${o.log}, ${o.character})`;
}

export async function renameBgmTrack(scope: BgmScope, id: number, title: string) {
  // 제목만 바꿀 때는 updated_at(오디오 캐시 버전)을 건드리지 않는다
  await sql`update bgm_tracks set title = ${title} where id = ${id} and ${where(scope)}`;
}

export async function deleteBgmTrack(scope: BgmScope, id: number) {
  await sql`delete from bgm_tracks where id = ${id} and ${where(scope)}`;
}

/** 목록 순서를 ids 순서대로 다시 매긴다 (이 곳의 곡만) */
export async function reorderBgmTracks(scope: BgmScope, ids: number[]) {
  await sql`
    update bgm_tracks t set sort = o.n
    from unnest(${ids}::int[]) with ordinality as o(id, n)
    where t.id = o.id and ${where(scope)}`;
}

/** 오디오 크기와 형식 (데이터는 읽지 않는다) */
export async function getBgmAudioInfo(id: number) {
  const [row] = await sql<{ size: number; mime: string; version: number }[]>`
    select octet_length(audio)::int as size, mime, floor(extract(epoch from updated_at) * 1000)::bigint as version
    from bgm_tracks where id = ${id} and kind = 'file'`;
  return row ?? null;
}

/** 오디오의 [start, start+length) 조각. external 저장이라 필요한 부분만 읽는다. */
export async function readBgmAudio(id: number, start: number, length: number) {
  const [row] = await sql<{ chunk: Buffer }[]>`
    select substring(audio from ${start + 1}::int for ${length}::int) as chunk from bgm_tracks where id = ${id}`;
  return row?.chunk ?? null;
}
