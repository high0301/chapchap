import "server-only";
import { sql } from "./db";
import { reactionsOf } from "./reactions";
import { thumbColumn } from "./thumbs";
import type { BoardCategory, BoardComment, BoardMemo, BoardPost, BoardPostSummary, BoardTag, DocumentMemoComment, Reacted } from "./types";

// 아카이브 조회. 로그인한 사용자 모두가 볼 수 있고, 수정 권한은 각 액션에서 확인한다.

const summaryColumns = () => sql`
  p.id, p.space_id as "spaceId", p.title, p.format, p.secret, p.author_id as "authorId", u.display_name as "authorName",
  to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
  (select count(*)::int from board_comments c where c.post_id = p.id) as "commentCount",
  (select count(*)::int from board_memos m where m.post_id = p.id) as "memoCount",
  ${thumbColumn("board", "p.id")} as "thumbId",
  case when cat.id is null then null else json_build_object('id', cat.id, 'name', cat.name) end as category,
  coalesce((
    select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.name)
    from board_post_tags pt join board_tags t on t.id = pt.tag_id where pt.post_id = p.id
  ), '[]'::json) as tags`;

const fromPosts = () => sql`
  board_posts p
  left join users u on u.id = p.author_id
  left join board_categories cat on cat.id = p.category_id`;

/** 한 아카이브 게시판(spaceId)의 글, 최근에 올린 순. 카테고리·태그로 거를 수 있다. */
export async function listBoardPosts(spaceId: number, filter: { categoryId?: number; tagId?: number } = {}): Promise<BoardPostSummary[]> {
  const { categoryId, tagId } = filter;
  return sql<BoardPostSummary[]>`
    select ${summaryColumns()} from ${fromPosts()}
    where p.space_id = ${spaceId}
      ${categoryId === undefined ? sql`` : sql`and p.category_id = ${categoryId}`}
      ${tagId === undefined ? sql`` : sql`and exists (select 1 from board_post_tags pt where pt.post_id = p.id and pt.tag_id = ${tagId})`}
    order by p.created_at desc, p.id desc`;
}

export async function getBoardPost(id: number): Promise<BoardPost | null> {
  const [row] = await sql<BoardPost[]>`
    select ${summaryColumns()}, p.raw, p.speakers, p.links, to_char(p.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt"
    from ${fromPosts()} where p.id = ${id}`;
  return row ?? null;
}

export async function listBoardComments(postId: number): Promise<BoardComment[]> {
  return sql<BoardComment[]>`
    select c.id, c.body, c.author_id as "authorId", u.display_name as "authorName", to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
           ${reactionsOf("board_comment_id", "c")} as reactions
    from board_comments c left join users u on u.id = c.author_id
    where c.post_id = ${postId} order by c.id`;
}

export async function listBoardCategories(spaceId: number): Promise<BoardCategory[]> {
  return sql<BoardCategory[]>`select id, name from board_categories where space_id = ${spaceId} order by id`;
}

export async function listBoardTags(spaceId: number): Promise<BoardTag[]> {
  return sql<BoardTag[]>`select id, name from board_tags where space_id = ${spaceId} order by name`;
}

/** 게시물에 붙은 메모와 댓글. 읽는 순서(위→아래, 왼→오른). */
export async function listBoardMemos(postId: number): Promise<BoardMemo[]> {
  const [memos, comments] = await Promise.all([
    sql<Omit<BoardMemo, "comments">[]>`
      select m.id, m.item_index as "itemIndex", m.x, m.y, m.body, m.author_id as "authorId", u.display_name as "authorName",
             to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
             to_char(m.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt",
             ${reactionsOf("board_memo_id", "m")} as reactions
      from board_memos m left join users u on u.id = m.author_id
      where m.post_id = ${postId} order by m.item_index, m.y, m.x, m.id`,
    sql<(Reacted<DocumentMemoComment> & { memoId: number })[]>`
      select c.id, c.memo_id as "memoId", c.body, c.author_id as "authorId", u.display_name as "authorName",
             to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
             ${reactionsOf("board_memo_comment_id", "c")} as reactions
      from board_memo_comments c
      join board_memos m on m.id = c.memo_id
      left join users u on u.id = c.author_id
      where m.post_id = ${postId} order by c.id`,
  ]);
  const byMemo = new Map<number, Reacted<DocumentMemoComment>[]>();
  for (const { memoId, ...c } of comments) {
    const list = byMemo.get(memoId);
    if (list) list.push(c);
    else byMemo.set(memoId, [c]);
  }
  return memos.map((m) => ({ ...m, comments: byMemo.get(m.id) ?? [] }));
}

/** PDF 내보내기용: 글과 대화 원문. ids 가 null 이면 전체 (최근에 올린 순) */
export async function listBoardPostsWithRaw(ids: number[] | null): Promise<BoardPost[]> {
  if (ids?.length === 0) return [];
  return sql<BoardPost[]>`
    select ${summaryColumns()}, p.raw, p.speakers, p.links, to_char(p.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt"
    from ${fromPosts()}
    ${ids ? sql`where p.id in ${sql(ids)}` : sql``}
    order by p.created_at desc, p.id desc
    limit 500`;
}
