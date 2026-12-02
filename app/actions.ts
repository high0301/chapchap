"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, destroySession } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { sql } from "@/lib/db";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/password.mjs";
import { safeNext } from "@/lib/next-path";
import { hit, reset } from "@/lib/rate-limit";
import { hasAnyUser, signupCode } from "@/lib/site-secrets";
import { createVisitorSession, destroyVisitorSession, getVisitorSettings } from "@/lib/visitor";

export type LoginState = { error?: string; username?: string };

const WINDOW = 15 * 60 * 1000;

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase().slice(0, 32);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!username || !password) return { error: "아이디와 비밀번호를 입력하세요.", username };

  // IP 별 제한은 보조 수단이다. 아이디별 제한은 IP 와 무관하게 항상 걸린다.
  const ip = clientIp(await headers());
  const byIp = hit(`login:ip:${ip}`, 20, WINDOW);
  const byUser = hit(`login:user:${username}`, 8, WINDOW);
  if (!byIp.ok || !byUser.ok) {
    const minutes = Math.ceil(Math.max(byIp.retryAfterMs, byUser.retryAfterMs) / 60000);
    return { error: `시도가 너무 많습니다. ${minutes}분 뒤에 다시 시도하세요.`, username };
  }

  const [user] = await sql<{ id: number; password_hash: string }[]>`
    select id, password_hash from users where username = ${username}`;
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) return { error: "아이디 또는 비밀번호가 올바르지 않습니다.", username };

  reset(`login:user:${username}`);
  await createSession(user.id);
  redirect(safeNext(form.get("next")));
}

export type SignupState = { error?: string; username?: string; displayName?: string };

function sameSecret(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function signup(_prev: SignupState, form: FormData): Promise<SignupState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const displayName = String(form.get("displayName") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("passwordConfirm") ?? "");
  const code = String(form.get("code") ?? "").trim();
  const keep = { username, displayName };

  // 첫 가입자(사이트 주인)는 코드 없이 가입한다. 그다음부터는 설정 화면의 초대 코드가 있어야 한다.
  // (로그인하면 모든 로그를 볼 수 있으므로)
  const first = !(await hasAnyUser());

  // 가입 코드 무작위 대입 방지
  const limit = hit(`signup:ip:${clientIp(await headers())}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return { error: "시도가 너무 많습니다. 잠시 뒤에 다시 시도하세요.", ...keep };

  if (!first && !sameSecret(code.toUpperCase(), (await signupCode()).toUpperCase())) {
    return { error: "초대 코드가 올바르지 않습니다.", ...keep };
  }
  if (!/^[a-z0-9_]{3,32}$/.test(username)) {
    return { error: "아이디는 영문 소문자, 숫자, _ 로 3~32자입니다.", ...keep };
  }
  if (displayName.length < 1 || displayName.length > 40) return { error: "이름은 1~40자로 입력하세요.", ...keep };
  if (password.length < 10 || password.length > 200) return { error: "비밀번호는 10자 이상이어야 합니다.", ...keep };
  if (password !== confirm) return { error: "비밀번호 확인이 일치하지 않습니다.", ...keep };

  const hash = await hashPassword(password);
  const result = await sql.begin(async (tx) => {
    // 코드 없이 가입하는 건 정말 첫 번째일 때만: 동시에 둘이 들어와도 한 명만 통과한다
    await tx`select pg_advisory_xact_lock(hashtext('signup'))`;
    if (first) {
      const [row] = await tx<{ exists: boolean }[]>`select exists (select 1 from users)`;
      if (row.exists) return { error: "taken" as const };
    }
    const [created] = await tx<{ id: number }[]>`
      insert into users (username, display_name, password_hash)
      values (${username}, ${displayName}, ${hash})
      on conflict (username) do nothing
      returning id`;
    return created ? { id: created.id } : { error: "duplicate" as const };
  });
  if (result.error === "taken") return { error: "방금 다른 사람이 먼저 가입했습니다. 초대 코드를 받아 다시 가입하세요.", ...keep };
  if (result.error === "duplicate") return { error: "이미 사용 중인 아이디입니다.", ...keep };
  if (!result.id) return { error: "가입하지 못했습니다.", ...keep };
  const user = { id: result.id };

  await createSession(user.id);
  redirect("/home");
}

export type ResetState = { error?: string; username?: string };

// 메일 발송 수단이 없어 초대 코드로 본인 확인을 대신한다. 코드를 아는 사람만 쓰는 사이트라 이걸로 충분하다.
// 주인이 로그인을 못 해 코드를 볼 수 없으면 Railway Variables 에 SIGNUP_CODE 를 넣어 그 값으로 재설정한다.
export async function resetPassword(_prev: ResetState, form: FormData): Promise<ResetState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase().slice(0, 32);
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("passwordConfirm") ?? "");
  const code = String(form.get("code") ?? "").trim();
  const keep = { username };

  // 가입 코드 무작위 대입 방지 (가입과 같은 코드라 같은 제한을 함께 쓴다)
  const limit = hit(`signup:ip:${clientIp(await headers())}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return { error: "시도가 너무 많습니다. 잠시 뒤에 다시 시도하세요.", ...keep };

  if (!username) return { error: "아이디를 입력하세요.", ...keep };
  if (!sameSecret(code.toUpperCase(), (await signupCode()).toUpperCase())) {
    return { error: "초대 코드가 올바르지 않습니다.", ...keep };
  }
  if (password.length < 10 || password.length > 200) return { error: "비밀번호는 10자 이상이어야 합니다.", ...keep };
  if (password !== confirm) return { error: "비밀번호 확인이 일치하지 않습니다.", ...keep };

  const hash = await hashPassword(password);
  const [user] = await sql<{ id: number }[]>`
    update users set password_hash = ${hash} where username = ${username} returning id`;
  if (!user) return { error: "없는 아이디입니다.", ...keep };

  // 다른 기기에 남은 로그인은 모두 끊고, 지금 기기로 새로 로그인한다.
  await sql`delete from sessions where user_id = ${user.id}`;
  reset(`login:user:${username}`);
  await createSession(user.id);
  redirect("/home");
}

export async function logout() {
  await destroySession();
  await destroyVisitorSession();
  redirect("/");
}

export type VisitState = { error?: string };

/** 방문자 코드(회원가입 코드와 별개, Settings 에서 정한다)를 맞히면 읽기 전용 방문자 접속을 연다. */
export async function visit(_prev: VisitState, form: FormData): Promise<VisitState> {
  const code = String(form.get("code") ?? "").trim().slice(0, 200);
  const { code: expected } = await getVisitorSettings();
  if (!expected) return { error: "지금은 방문자를 받지 않습니다." };

  // 코드 무작위 대입 방지
  const limit = hit(`visit:ip:${clientIp(await headers())}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return { error: "시도가 너무 많습니다. 잠시 뒤에 다시 시도하세요." };

  if (!code || !sameSecret(code, expected)) return { error: "방문자 코드가 올바르지 않습니다." };
  await createVisitorSession();
  redirect("/home");
}
