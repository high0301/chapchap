import "server-only";
import { cache } from "react";
import { getViewer } from "./auth";
import { sql } from "./db";
import { hashPassword } from "./password.mjs";
import { getSiteSettings } from "./site-settings";
import type { SecretKind } from "./secret-shared";

// 비밀글. 사이트 관리자(먼저 가입한 두 사람)는 항상 읽는다.
// 그 밖의 사람(방문자 등)은 글에 비밀번호가 있고 그것을 맞혔을 때만 읽는다 (secret_unlocks).

export const SECRET_TABLE: Record<SecretKind, string> = {
  log: "logs",
  board: "board_posts",
  world: "world_posts",
  gallery: "gallery_images",
  document: "documents",
};

/** 비밀글 대신 보여 줄 제목 */
export const SECRET_TITLE = "비밀글입니다";

/** 지금 보는 사람이 어떤 비밀글을 읽을 수 있는지 (요청마다 한 번 읽는다) */
export const getSecretAccess = cache(async () => {
  const viewer = await getViewer();
  let admin = false;
  if (viewer?.kind === "member") {
    const admins = await sql<{ id: number }[]>`select id from users order by id limit 2`;
    admin = admins.some((a) => a.id === viewer.user.id);
  }
  const unlocked = new Set<string>();
  if (viewer && !admin) {
    const rows = await sql<{ kind: SecretKind; post_id: number }[]>`
      select kind, post_id from secret_unlocks where actor_id = ${viewer.actorId}`;
    for (const r of rows) unlocked.add(`${r.kind}:${r.post_id}`);
  }
  return {
    admin,
    canRead: (kind: SecretKind, id: number, secret: boolean) => !secret || admin || unlocked.has(`${kind}:${id}`),
  };
});

/** 글 하나의 비밀 여부. 글이 없으면 null. */
export async function getSecretInfo(kind: SecretKind, id: number) {
  const [row] = await sql<{ secret: boolean; hasPassword: boolean }[]>`
    select secret, secret_password is not null as "hasPassword" from ${sql(SECRET_TABLE[kind])} where id = ${id}`;
  return row ?? null;
}

/** 지금 보는 사람이 이 글을 읽을 수 있는지. 글이 없으면 true (없는 글 처리는 부르는 쪽에서). */
export async function canReadPost(kind: SecretKind, id: number) {
  const info = await getSecretInfo(kind, id);
  return !info || (await getSecretAccess()).canRead(kind, id, info.secret);
}

/** 목록에서 읽을 수 없는 비밀글은 제목 등을 가리고 locked 를 붙인다. */
export async function maskSecret<T extends { id: number; secret: boolean }>(
  kind: SecretKind,
  rows: T[],
  hide: (row: T) => Partial<T>,
): Promise<(T & { locked: boolean })[]> {
  const { canRead } = await getSecretAccess();
  return rows.map((r) => (canRead(kind, r.id, r.secret) ? { ...r, locked: false } : { ...r, ...hide(r), locked: true }));
}

/** Settings 에서 비밀글 기능을 켰는지 */
export async function secretPostsEnabled() {
  return (await getSiteSettings()).secretPosts;
}

/**
 * 글쓰기/수정 폼의 비밀글 칸 (secret, secretPassword, secretPasswordClear). FormData 나 같은 이름의 값을 주는 get.
 * secret: undefined 면 그대로 둔다 (비밀글 기능이 꺼져 있어 칸이 없을 때. 새 글은 false).
 * password: 새로 저장할 해시, null 이면 비밀번호 없음, undefined 면 그대로 둔다(수정에서 비워 둔 경우).
 */
export async function readSecretForm(form: {
  get(name: string): unknown;
}): Promise<{ secret: boolean | undefined; password: string | null | undefined } | { error: string }> {
  if (!(await secretPostsEnabled())) return { secret: undefined, password: undefined };
  const secret = form.get("secret") === "on";
  if (!secret) return { secret, password: null };
  const pw = String(form.get("secretPassword") ?? "");
  if (pw.length > 100) return { error: "비밀번호는 100자까지 쓸 수 있습니다." };
  if (pw) return { secret, password: await hashPassword(pw) };
  return { secret, password: form.get("secretPasswordClear") === "on" ? null : undefined };
}
