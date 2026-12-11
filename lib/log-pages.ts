import "server-only";
import { sql } from "./db";
import { HttpError } from "./http";
import { CHANNEL, notifyMeta } from "./realtime";
import { LOG_PAGE_NAME_MAX, LOG_PAGES_MAX, type LogPage } from "./types";

// 로그 안의 채팅 페이지(탭). 기본 페이지(메인)는 표에 없고 posts.page_id 가 null 이다.

export async function listLogPages(logId: number): Promise<LogPage[]> {
  // 개인 페이지 이름은 주인 이름을 따라간다.
  return sql<LogPage[]>`
    select p.id, coalesce(u.display_name, p.name) as name, p.owner_id as "ownerId"
    from log_pages p left join users u on u.id = p.owner_id
    where p.log_id = ${logId} order by p.id`;
}

/**
 * 통합·개인 방식 로그: 캐릭터 주인(참가자)마다 개인 페이지가 있게 한다. 새로 만든 게 있으면 알린다.
 * 캐릭터를 빼도 이미 있는 개인 페이지(와 글)는 남긴다.
 */
export async function ensurePersonalPages(logId: number) {
  const rows = await sql`
    insert into log_pages (log_id, name, owner_id)
    select distinct ${logId}::int, left(u.display_name, ${LOG_PAGE_NAME_MAX}), c.owner_id
    from log_characters lc
    join characters c on c.id = lc.character_id
    join users u on u.id = c.owner_id
    where lc.log_id = ${logId}
    on conflict (log_id, owner_id) where owner_id is not null do nothing
    returning id`;
  if (rows.length) await notifyMeta(logId, "pages");
}

/** 통합 대화(기본 페이지)를 이 글까지 봤다. 뒤로 가지는 않는다. */
export async function markSharedRead(logId: number, userId: number, postId: number) {
  await sql`
    insert into log_shared_reads (log_id, user_id, last_post_id) values (${logId}, ${userId}, ${postId})
    on conflict (log_id, user_id) do update set last_post_id = greatest(log_shared_reads.last_post_id, excluded.last_post_id)`;
}

export async function getSharedRead(logId: number, userId: number) {
  const [row] = await sql<{ last_post_id: number }[]>`
    select last_post_id from log_shared_reads where log_id = ${logId} and user_id = ${userId}`;
  return row?.last_post_id ?? 0;
}

export function validatePageName(raw: unknown) {
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!name) throw new HttpError(400, "페이지 이름을 쓰세요.");
  if (name.length > LOG_PAGE_NAME_MAX) throw new HttpError(400, `페이지 이름은 ${LOG_PAGE_NAME_MAX}자까지 쓸 수 있습니다.`);
  return name;
}

export async function createLogPage(logId: number, name: string) {
  const page = await sql.begin(async (tx) => {
    const [log] = await tx`select id from logs where id = ${logId} for update`;
    if (!log) throw new HttpError(404, "로그를 찾을 수 없습니다.");
    const [{ count }] = await tx<{ count: number }[]>`
      select count(*)::int as count from log_pages where log_id = ${logId} and owner_id is null`;
    if (count >= LOG_PAGES_MAX) throw new HttpError(400, `페이지는 ${LOG_PAGES_MAX}개까지 만들 수 있습니다.`);
    const [row] = await tx<LogPage[]>`
      insert into log_pages (log_id, name) values (${logId}, ${name}) returning id, name, owner_id as "ownerId"`;
    return row;
  });
  await notifyMeta(logId, "pages");
  return page;
}

export async function renameLogPage(logId: number, pageId: number, name: string) {
  // 개인 페이지는 주인 이름을 따르므로 바꾸지 않는다.
  const [row] = await sql<LogPage[]>`
    update log_pages set name = ${name} where id = ${pageId} and log_id = ${logId} and owner_id is null
    returning id, name, owner_id as "ownerId"`;
  if (!row) throw new HttpError(404, "이름을 바꿀 수 있는 페이지가 아닙니다.");
  await notifyMeta(logId, "pages");
  return row;
}

/** 글이 남아 있는 페이지는 지우지 않는다. (지워진 글은 page_id 가 null 이 되어 메인으로 돌아간다) */
export async function deleteLogPage(logId: number, pageId: number) {
  await sql.begin(async (tx) => {
    const [page] = await tx<{ owner_id: number | null }[]>`
      select owner_id from log_pages where id = ${pageId} and log_id = ${logId} for update`;
    if (!page) throw new HttpError(404, "페이지를 찾을 수 없습니다.");
    if (page.owner_id !== null) throw new HttpError(400, "개인 페이지는 지울 수 없습니다.");
    // 그 페이지의 글도 함께 지운다. 글 삭제(lib/posts.ts deletePost)와 같은 방식이라
    // rev 를 올려 알리면 다른 사람 화면에서도 사라진다.
    const removed = await tx<{ id: number; rev: string }[]>`
      update posts set body = '', deleted_at = now(), rev = nextval('post_rev_seq')
      where page_id = ${pageId} and log_id = ${logId} and deleted_at is null
      returning id, rev`;
    if (removed.length) {
      await tx`delete from bookmarks where post_id in ${tx(removed.map((r) => r.id))}`;
      const rev = Math.max(...removed.map((r) => Number(r.rev)));
      await tx`select pg_notify(${CHANNEL}, ${JSON.stringify({ logId, rev })})`;
    }
    await tx`delete from log_pages where id = ${pageId}`;
  });
  await notifyMeta(logId, "pages");
}
