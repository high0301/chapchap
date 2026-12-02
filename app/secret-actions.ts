"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { actingId, getViewer } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { sql } from "@/lib/db";
import { verifyPassword } from "@/lib/password.mjs";
import { hit } from "@/lib/rate-limit";
import { SECRET_TABLE } from "@/lib/secret";
import type { SecretKind } from "@/lib/secret-shared";

/** 비밀글 비밀번호를 맞히면 이 사람(회원·방문자)에게 그 글을 열어 둔다. */
export async function unlockSecret(kind: SecretKind, id: number, password: string): Promise<{ error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "로그인이 필요합니다." };
  if (!(kind in SECRET_TABLE) || !Number.isInteger(id) || typeof password !== "string") return { error: "잘못된 요청입니다." };

  // 비밀번호 무작위 대입 방지
  const limit = hit(`secret:ip:${clientIp(await headers())}`, 10, 10 * 60 * 1000);
  if (!limit.ok) return { error: "시도가 너무 많습니다. 잠시 뒤에 다시 시도하세요." };

  const [row] = await sql<{ secret_password: string | null }[]>`
    select secret_password from ${sql(SECRET_TABLE[kind])} where id = ${id} and secret`;
  if (!row?.secret_password) return { error: "비밀번호로 열 수 없는 글입니다." };
  if (!password || !(await verifyPassword(password.slice(0, 100), row.secret_password))) {
    return { error: "비밀번호가 올바르지 않습니다." };
  }
  const actor = await actingId(viewer);
  if (actor === null) return { error: "요청이 너무 많습니다. 잠시 뒤에 다시 시도하세요." };
  await sql`
    insert into secret_unlocks (actor_id, kind, post_id) values (${actor}, ${kind}, ${id})
    on conflict do nothing`;
  refresh();
  return {};
}
