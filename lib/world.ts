import "server-only";
import { sql } from "./db";
import { thumbColumn } from "./thumbs";
import type {
  WorldCategory,
  WorldComment,
  WorldField,
  WorldLink,
  WorldMemo,
  WorldPost,
  WorldPostRef,
  WorldPostSummary,
  WorldRealm,
  WorldTag,
  WorldTemplate,
} from "./types";

// WORLD 조회. 로그인한 사용자 모두가 볼 수 있고, 수정 권한은 각 액션에서 확인한다.

const ts = (col: string) => sql`to_char(${sql(col)} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

const baseColumns = () => sql`
  p.id, p.space_id as "spaceId", p.title, p.secret, p.author_id as "authorId", u.display_name as "authorName", ${ts("p.created_at")} as "createdAt",
  (select count(*)::int from world_comments c where c.post_id = p.id) as "commentCount",
  (select count(*)::int from world_memos m where m.post_id = p.id) as "memoCount",
  ${thumbColumn("world", "p.id")} as "thumbId",
  case when cat.id is null then null else json_build_object('id', cat.id, 'name', cat.name) end as category,
  case when r.id is null then null else json_build_object('id', r.id, 'name', r.name) end as realm,
  p.importance,
  coalesce((
    select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.name)
    from world_post_tags pt join world_tags t on t.id = pt.tag_id where pt.post_id = p.id
  ), '[]'::json) as tags`;

const fromPosts = () => sql`
  world_posts p
  left join users u on u.id = p.author_id
  left join world_categories cat on cat.id = p.category_id
  left join world_realms r on r.id = p.realm_id`;

const EXCERPT_MAX = 160;

/** 목록 카드에 쓸 첫 이미지와 짧은 글 */
function cardOf(fields: WorldField[]) {
  let thumb: number | null = null;
  let excerpt = "";
  for (const f of fields) {
    if (thumb === null && f.type === "image" && f.images.length > 0) thumb = f.images[0];
    if (excerpt.length < EXCERPT_MAX) {
      const text = f.type === "text" || f.type === "longtext" ? f.text : f.type === "list" ? f.items.join(" · ") : "";
      if (text) excerpt += (excerpt ? "\n" : "") + (f.title ? `${f.title}: ` : "") + text;
    }
  }
  return { thumb, excerpt: excerpt.length > EXCERPT_MAX ? excerpt.slice(0, EXCERPT_MAX) + "…" : excerpt };
}

/** LIKE 의 %, _ 를 글자 그대로 찾게 한다 */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** 중요도 높은 순, 같으면 최근에 올린 순. 세계의 분류·카테고리·태그·검색어로 거를 수 있다. 검색은 제목·필드·태그 이름에서 찾는다. */
export async function listWorldPosts(
  spaceId: number,
  filter: { realmId?: number; categoryId?: number; tagId?: number; q?: string } = {},
): Promise<WorldPostSummary[]> {
  const { realmId, categoryId, tagId } = filter;
  const words = (filter.q ?? "").split(/\s+/).filter(Boolean).slice(0, 5);
  const rows = await sql<(Omit<WorldPostSummary, "thumb" | "excerpt"> & { fields: WorldField[] })[]>`
    select ${baseColumns()}, p.fields, p.board_x as "boardX", p.board_y as "boardY" from ${fromPosts()}
    where p.space_id = ${spaceId}
      ${realmId === undefined ? sql`` : sql`and p.realm_id = ${realmId}`}
      ${categoryId === undefined ? sql`` : sql`and p.category_id = ${categoryId}`}
      ${tagId === undefined ? sql`` : sql`and exists (select 1 from world_post_tags pt where pt.post_id = p.id and pt.tag_id = ${tagId})`}
      ${words.reduce((acc, w) => {
        const like = `%${likeEscape(w)}%`;
        return sql`${acc} and (p.search_text ilike ${like} or exists (
          select 1 from world_post_tags pt join world_tags t on t.id = pt.tag_id where pt.post_id = p.id and t.name ilike ${like}))`;
      }, sql``)}
    order by p.importance desc, p.created_at desc, p.id desc`;
  return rows.map(({ fields, ...r }) => ({ ...r, ...cardOf(fields) }));
}

export async function getWorldPost(id: number): Promise<WorldPost | null> {
  const [row] = await sql<WorldPost[]>`
    select ${baseColumns()}, p.fields, ${ts("p.updated_at")} as "updatedAt",
      coalesce((
        select json_agg(json_build_object('id', o.id, 'title', o.title, 'realmId', o.realm_id, 'label', l.label, 'secret', o.secret) order by o.title)
        from world_links l join world_posts o on o.id = case when l.a_id = p.id then l.b_id else l.a_id end
        where l.a_id = p.id or l.b_id = p.id
      ), '[]'::json) as links
    from ${fromPosts()} where p.id = ${id}`;
  return row ?? null;
}

/** 한 월드 게시판의 연결 [작은 id, 큰 id] 쌍 전부 (연관성 보드의 선) */
export async function listWorldLinks(spaceId: number): Promise<WorldLink[]> {
  return sql<WorldLink[]>`
    select l.a_id as a, l.b_id as b, l.label from world_links l
    join world_posts p on p.id = l.a_id where p.space_id = ${spaceId}`;
}

/** 글 연결 고르기용 그 게시판의 글 목록 (제목 순) */
export async function listWorldPostRefs(spaceId: number): Promise<WorldPostRef[]> {
  return sql<WorldPostRef[]>`
    select id, title, realm_id as "realmId" from world_posts where space_id = ${spaceId} order by title, id`;
}

export async function listWorldRealms(spaceId: number): Promise<WorldRealm[]> {
  return sql<WorldRealm[]>`select id, name from world_realms where space_id = ${spaceId} order by id`;
}

export async function listWorldComments(postId: number): Promise<WorldComment[]> {
  return sql<WorldComment[]>`
    select c.id, c.body, c.author_id as "authorId", u.display_name as "authorName", ${ts("c.created_at")} as "createdAt"
    from world_comments c left join users u on u.id = c.author_id
    where c.post_id = ${postId} order by c.id`;
}

export async function listWorldCategories(spaceId: number): Promise<WorldCategory[]> {
  return sql<WorldCategory[]>`select id, name from world_categories where space_id = ${spaceId} order by id`;
}

export async function listWorldTags(spaceId: number): Promise<WorldTag[]> {
  return sql<WorldTag[]>`select id, name from world_tags where space_id = ${spaceId} order by name`;
}

export async function listWorldTemplates(spaceId: number): Promise<WorldTemplate[]> {
  return sql<WorldTemplate[]>`select id, name, fields from world_templates where space_id = ${spaceId} order by name`;
}

/** 글에 붙은 메모와 그 댓글. 붙인 순서. */
export async function listWorldMemos(postId: number): Promise<WorldMemo[]> {
  const [memos, comments] = await Promise.all([
    sql<Omit<WorldMemo, "comments">[]>`
      select m.id, m.field_id as "fieldId", m.x, m.y, m.body, m.author_id as "authorId", u.display_name as "authorName",
             ${ts("m.created_at")} as "createdAt", ${ts("m.updated_at")} as "updatedAt"
      from world_memos m left join users u on u.id = m.author_id
      where m.post_id = ${postId} order by m.id`,
    sql<(WorldComment & { memoId: number })[]>`
      select c.id, c.memo_id as "memoId", c.body, c.author_id as "authorId", u.display_name as "authorName", ${ts("c.created_at")} as "createdAt"
      from world_memo_comments c
      join world_memos m on m.id = c.memo_id
      left join users u on u.id = c.author_id
      where m.post_id = ${postId} order by c.id`,
  ]);
  const byMemo = new Map<number, WorldComment[]>();
  for (const { memoId, ...c } of comments) {
    const list = byMemo.get(memoId);
    if (list) list.push(c);
    else byMemo.set(memoId, [c]);
  }
  return memos.map((m) => ({ ...m, comments: byMemo.get(m.id) ?? [] }));
}
