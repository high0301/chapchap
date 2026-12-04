import { sql } from "@/lib/db";

/** 가입할 수 있는 최대 인원. 다 차면 가입 코드를 알아도 가입할 수 없다. */
export const MAX_USERS = 2;

export async function isSignupFull() {
  const [{ count }] = await sql<{ count: number }[]>`select count(*)::int as count from users`;
  return count >= MAX_USERS;
}
