import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";
import { loginUrl, PATH_HEADER } from "./next-path";
import { getVisitorId, getVisitorSettings } from "./visitor";
import type { VisitorSection } from "./visitor-shared";

export const SESSION_COOKIE = "rp_session";
const SESSION_DAYS = 30;

export type User = { id: number; username: string; displayName: string };

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function getSessionToken() {
  try {
    return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
  } catch (err) {
    // Next 16.4 개발 모드 버그: 서버 액션(로그인 등) 처리 중 다시 그리는 화면에서 cookies() 를 부르면
    // "Received an underlying cookies object that does not match ..." 인베리언트를 던진다.
    // 그때만 요청 헤더의 Cookie 에서 직접 읽는다. 다른 오류는 그대로 올린다.
    if (!(err instanceof Error && err.message.includes("underlying cookies object"))) throw err;
    return readCookieHeader((await headers()).get("cookie"), SESSION_COOKIE);
  }
}

function readCookieHeader(header: string | null, name: string): string | null {
  for (const part of header?.split(";") ?? []) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim(); // base64url 토큰이라 디코딩할 것이 없다
  }
  return null;
}

/** 토큰으로 사용자 조회. 만료/폐기된 세션이면 null. */
export async function userFromToken(token: string): Promise<User | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const rows = await sql<{ id: number; username: string; display_name: string }[]>`
    select u.id, u.username, u.display_name
    from sessions s join users u on u.id = s.user_id
    where s.id = ${hashToken(token)} and s.expires_at > now()`;
  const row = rows[0];
  return row ? { id: row.id, username: row.username, displayName: row.display_name } : null;
}

/** 현재 요청의 로그인 사용자. 한 요청 안에서는 한 번만 조회된다. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = await getSessionToken();
  return token ? userFromToken(token) : null;
});

/** 페이지/서버 액션용: 로그인 안 되어 있으면 로그인 화면으로 보낸다. 방문자도 로그인 화면으로 간다. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(loginUrl((await headers()).get(PATH_HEADER)));
  return user;
}

/**
 * 화면을 보는 사람: 회원 또는 방문자(코드로 들어온 읽기 전용 접속).
 * actorId 는 반응을 누른 사람을 가리키는 값이다. 회원은 user id, 방문자는 -visitor id (화면의 meId 로도 쓴다).
 * 방문자의 actorId 는 음수라 어떤 글의 작성자와도 같지 않다.
 */
export type Viewer =
  | { kind: "member"; user: User; actorId: number; readOnly: false; showBlurred: true }
  | { kind: "visitor"; visitorId: number; actorId: number; readOnly: true; showBlurred: boolean; sections: VisitorSection[]; spaceIds: number[] };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const user = await getCurrentUser();
  if (user) return { kind: "member", user, actorId: user.id, readOnly: false, showBlurred: true };
  const visitorId = await getVisitorId();
  if (!visitorId) return null;
  const s = await getVisitorSettings();
  return { kind: "visitor", visitorId, actorId: -visitorId, readOnly: true, showBlurred: s.showBlurred, sections: s.sections, spaceIds: s.spaceIds };
});

/** 방문자가 이 메뉴를 볼 수 있는지 (회원은 항상 true) */
export function canView(viewer: Viewer, section: VisitorSection | "home") {
  return viewer.kind === "member" || section === "home" || viewer.sections.includes(section);
}

/**
 * 읽기 화면용: 회원은 그대로, 방문자는 열어 둔 메뉴일 때만 통과한다.
 * 아무도 아니면 로그인 화면으로, 막힌 메뉴에 들어온 방문자는 홈으로 보낸다.
 */
export async function requireViewer(section: VisitorSection | "home"): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(loginUrl((await headers()).get(PATH_HEADER)));
  if (!canView(viewer, section)) redirect("/home");
  return viewer;
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql`insert into sessions (id, user_id, expires_at) values (${hashToken(token)}, ${userId}, ${expires})`;
  // 만료 세션 정리 (사용자가 둘뿐이라 로그인 시점에 해도 충분)
  await sql`delete from sessions where expires_at < now()`;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await sql`delete from sessions where id = ${hashToken(token)}`;
  store.delete(SESSION_COOKIE);
}
