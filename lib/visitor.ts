import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { sql } from "./db";
import { isVisitorSection, type VisitorSettings } from "./visitor-shared";

// 방문자 접속. 회원 세션(rp_session)과 쿠키·테이블을 따로 쓴다.
export const VISITOR_COOKIE = "rp_visitor";
const VISITOR_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** 방문자 코드·열람 범위 (요청마다 한 번 읽는다) */
export const getVisitorSettings = cache(async (): Promise<VisitorSettings> => {
  // 배포용: 열람 범위는 게시판(visitor_spaces)으로 정하고, 메뉴 종류는 그 게시판들의 종류로 만든다.
  const [row] = await sql<{ code: string | null; show_blurred: boolean; space_ids: number[]; kinds: string[] }[]>`
    select v.code, v.show_blurred,
      coalesce((select array_agg(vs.space_id order by vs.space_id) from visitor_spaces vs), '{}') as space_ids,
      coalesce((select array_agg(distinct s.kind) from visitor_spaces vs join spaces s on s.id = vs.space_id), '{}') as kinds
    from visitor_settings v where v.id = 1`;
  return {
    code: row?.code ?? null,
    sections: (row?.kinds ?? []).filter(isVisitorSection),
    spaceIds: row?.space_ids ?? [],
    showBlurred: row?.show_blurred ?? false,
  };
});

/**
 * 코드를 바꾸거나 끄면 지금까지의 방문자 접속을 모두 끊는다. (반응을 구분하려고 줄은 남긴다)
 * 배포용: s.sections 는 쓰지 않고, s.spaceIds 에 든(지금 있는) 게시판의 종류로 채운다.
 */
export async function saveVisitorSettings(s: Omit<VisitorSettings, "sections">) {
  const prev = await getVisitorSettings();
  await sql.begin(async (tx) => {
    await tx`delete from visitor_spaces`;
    await tx`insert into visitor_spaces (space_id) select id from spaces where id = any(${s.spaceIds}::int[])`;
    await tx`
      update visitor_settings
      set code = ${s.code},
        sections = coalesce((select array_agg(distinct sp.kind) from visitor_spaces vs join spaces sp on sp.id = vs.space_id), '{}'),
        show_blurred = ${s.showBlurred}, updated_at = now()
      where id = 1`;
    if (prev.code !== s.code) await tx`update visitors set expires_at = now() where expires_at > now()`;
  });
}

export async function getVisitorToken() {
  // cookies() 가 던지는 오류(프리렌더 중단 신호 등)는 삼키지 않는다.
  return (await cookies()).get(VISITOR_COOKIE)?.value ?? null;
}

/** 토큰으로 방문자 id 조회. 방문자 코드가 꺼져 있거나 만료됐으면 null. */
export async function visitorFromToken(token: string): Promise<number | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [row] = await sql<{ id: number }[]>`
    select v.id from visitors v, visitor_settings s
    where v.token_hash = ${hashToken(token)} and v.expires_at > now() and s.id = 1 and s.code is not null`;
  return row?.id ?? null;
}

/** 현재 요청의 방문자 id */
export const getVisitorId = cache(async (): Promise<number | null> => {
  const token = await getVisitorToken();
  return token ? visitorFromToken(token) : null;
});

export async function createVisitorSession() {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + VISITOR_DAYS * 24 * 60 * 60 * 1000);
  await sql`insert into visitors (token_hash, expires_at) values (${hashToken(token)}, ${expires})`;
  (await cookies()).set(VISITOR_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroyVisitorSession() {
  const store = await cookies();
  const token = store.get(VISITOR_COOKIE)?.value;
  if (token) await sql`update visitors set expires_at = now() where token_hash = ${hashToken(token)}`;
  store.delete(VISITOR_COOKIE);
}
