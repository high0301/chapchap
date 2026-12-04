"use server";

import { redirect } from "next/navigation";
import { getCurrentUser, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { destroySuperSession, hashCode, isSuper, newCode } from "@/lib/recovery";

/** 내 개인 복구 코드를 새로 만든다. 예전 코드는 더 이상 쓸 수 없다. */
export async function renewMyRecoveryCode(): Promise<{ code: string }> {
  const user = await requireUser();
  const code = newCode();
  await sql`update users set recovery_code_hash = ${hashCode(code)} where id = ${user.id}`;
  return { code };
}

/**
 * 다른 회원의 1회용 비밀번호 재설정 코드를 만든다 (1시간 동안 유효, 새로 만들면 이전 것은 무효).
 * 회원은 다른 회원 것만, super 계정은 누구 것이든 만들 수 있다.
 */
export async function issueResetCode(userId: number): Promise<{ code?: string; error?: string }> {
  if (!Number.isInteger(userId)) return { error: "잘못된 요청입니다." };
  const me = await getCurrentUser();
  const allowed = (me && me.id !== userId) || (await isSuper());
  if (!allowed) return { error: "권한이 없습니다." };
  const code = newCode();
  const [row] = await sql<{ id: number }[]>`
    update users set reset_code_hash = ${hashCode(code)}, reset_code_expires_at = now() + interval '1 hour'
    where id = ${userId} returning id`;
  if (!row) return { error: "없는 회원입니다." };
  return { code };
}

export async function leaveSuper() {
  await destroySuperSession();
  redirect("/");
}
