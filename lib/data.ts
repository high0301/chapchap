import "server-only";
import { sql } from "./db";
import { reactionsOf } from "./reactions";
import { characterImageUrl, type CharacterImage, type GalleryItem, type GalleryLogRef, type GalleryPhoto, type GalleryTag, type GalleryThumb } from "./types";
import { thumbColumn } from "./thumbs";
import type { BoardLink, Bookmark, CharacterProfile, CharacterRef, CharacterWithOwner, DiceResult, DocumentItem, PostScript, LogScriptRef, LogCard, LogCategory, LogMode, LogSummary, Post, StandingSide } from "./types";

// 이 모듈의 함수들은 권한 확인이 끝난 호출부에서만 쓴다.
// (로그는 로그인한 사용자 모두가 볼 수 있고, 수정 권한은 각 호출부에서 확인)

function avatarUrl(id: number, hasAvatar: boolean, updatedAt: Date) {
  return hasAvatar ? `/api/characters/${id}/avatar?v=${updatedAt.getTime()}` : null;
}

type CharacterRow = { id: number; name: string; has_avatar: boolean; updated_at: Date };
function toCharacterRef(r: CharacterRow): CharacterRef {
  return { id: r.id, name: r.name, avatarUrl: avatarUrl(r.id, r.has_avatar, r.updated_at) };
}

// ---------- characters ----------

export async function listMyCharacters(userId: number): Promise<(CharacterRef & { used: boolean })[]> {
  const rows = await sql<(CharacterRow & { used: boolean })[]>`
    select c.id, c.name, c.avatar is not null as has_avatar, c.updated_at,
           exists(select 1 from posts p where p.character_id = c.id) as used
    from characters c where c.owner_id = ${userId} and c.deleted_at is null
    order by c.id`;
  return rows.map((r) => ({ ...toCharacterRef(r), used: r.used }));
}

export async function listAllCharacters(): Promise<CharacterWithOwner[]> {
  const rows = await sql<(CharacterRow & { owner_id: number; owner_name: string })[]>`
    select c.id, c.name, c.avatar is not null as has_avatar, c.updated_at,
           c.owner_id, u.display_name as owner_name
    from characters c join users u on u.id = c.owner_id
    where c.deleted_at is null
    order by u.id, c.id`;
  return rows.map((r) => ({ ...toCharacterRef(r), ownerId: r.owner_id, ownerName: r.owner_name }));
}

type ProfileRow = CharacterRow & {
  owner_id: number;
  owner_name: string;
  short_name: string | null;
  age: string | null;
  gender: string | null;
  height: string | null;
  appearance: string | null;
  description: string | null;
  has_portrait: boolean;
  portrait_x: number;
  portrait_y: number;
};

const profileColumns = () => sql`
  c.id, c.name, c.avatar is not null as has_avatar, c.updated_at, c.owner_id, u.display_name as owner_name,
  c.short_name, c.age, c.gender, c.height, c.appearance, c.description, c.portrait is not null as has_portrait,
  c.portrait_x, c.portrait_y`;

function toProfile(r: ProfileRow): CharacterProfile {
  return {
    ...toCharacterRef(r),
    ownerId: r.owner_id,
    ownerName: r.owner_name,
    shortName: r.short_name,
    age: r.age,
    gender: r.gender,
    height: r.height,
    appearance: r.appearance,
    description: r.description,
    portraitUrl: r.has_portrait ? `/api/characters/${r.id}/portrait?v=${r.updated_at.getTime()}` : null,
    portraitX: r.portrait_x,
    portraitY: r.portrait_y,
  };
}

/** 프로필 페이지용: 삭제되지 않은 모든 캐릭터 (이미지 데이터는 제외) */
export async function listProfiles(): Promise<CharacterProfile[]> {
  const rows = await sql<ProfileRow[]>`
    select ${profileColumns()}
    from characters c join users u on u.id = c.owner_id
    where c.deleted_at is null
    order by u.id, c.id`;
  return rows.map(toProfile);
}

/** 한 프로필 게시판(spaceId)의 좌/우 조합. 모두가 같이 본다. 아무도 고른 적 없으면 null */
export async function getProfilePair(spaceId: number): Promise<[number | null, number | null] | null> {
  const [row] = await sql<{ left_id: number | null; right_id: number | null; saved_at: Date | null }[]>`
    select left_id, right_id, saved_at from profile_space_stage where space_id = ${spaceId}`;
  return row?.saved_at ? [row.left_id, row.right_id] : null;
}

/** 수정 화면용: 내 캐릭터만 */
export async function getMyCharacter(id: number, userId: number): Promise<CharacterProfile | null> {
  const [row] = await sql<ProfileRow[]>`
    select ${profileColumns()}
    from characters c join users u on u.id = c.owner_id
    where c.id = ${id} and c.owner_id = ${userId} and c.deleted_at is null`;
  return row ? toProfile(row) : null;
}

// ---------- logs ----------

/** 로그(별칭 l)의 카테고리 (json, 없으면 null) */
/** 로그에 올려 둔 스크립트 { name, entries } (없으면 null) */
const logScriptColumn = () => sql`
  (select json_build_object('name', s.name, 'entries', jsonb_array_length(s.data->'entries')) from log_scripts s where s.log_id = l.id)`;

const logCategoryColumn = () => sql`
  (select json_build_object('id', c.id, 'name', c.name) from log_categories c where c.id = l.category_id)`;

/** 로그 목록: 한 게시판(spaceId)의 로그 (categoryId 를 주면 그 카테고리 로그만) */
export async function listLogs(spaceId: number, categoryId?: number): Promise<LogCard[]> {
  const rows = await sql<
    {
      id: number;
      title: string | null;
      log_date: string;
      post_count: number;
      last_post_at: Date | null;
      category: LogCategory | null;
      secret: boolean;
      script: LogScriptRef | null;
      author_name: string | null;
      note_count: number;
      thumb_id: number | null;
    }[]
  >`
    select l.id, l.title, l.secret, to_char(l.log_date, 'YYYY-MM-DD') as log_date,
      ${logScriptColumn()} as script,
      (select count(*)::int from posts p where p.log_id = l.id and p.deleted_at is null) as post_count,
      (select max(p.created_at) from posts p where p.log_id = l.id and p.deleted_at is null) as last_post_at,
      (select u.display_name from users u where u.id = l.created_by) as author_name,
      (select count(*)::int from bookmark_notes n join posts p on p.id = n.post_id
        where p.log_id = l.id and p.deleted_at is null) as note_count,
      ${thumbColumn("log", "l.id")} as thumb_id,
      ${logCategoryColumn()} as category
    from logs l
    where l.space_id = ${spaceId}
    ${categoryId !== undefined ? sql`and l.category_id = ${categoryId}` : sql``}
    order by l.log_date desc, l.id desc`;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    logDate: r.log_date,
    postCount: r.post_count,
    lastPostAt: r.last_post_at?.toISOString() ?? null,
    category: r.category,
    secret: r.secret,
    script: r.script,
    authorName: r.author_name,
    noteCount: r.note_count,
    thumbId: r.thumb_id,
  }));
}

/** 한 게시판의 카테고리 전부, 만든 순서대로 (고른 로그가 없어도 남는다) */
export async function listLogCategories(spaceId: number): Promise<LogCategory[]> {
  return sql<LogCategory[]>`select id, name from log_categories where space_id = ${spaceId} order by id`;
}

export type LogDetail = {
  mode: LogMode;
  id: number;
  /** 이 로그가 속한 게시판 */
  spaceId: number;
  title: string | null;
  logDate: string;
  createdBy: number | null;
  /** 비밀글 */
  secret: boolean;
  /** side: 스탠딩이 서는 쪽. null 이면 보는 사람 기준(내 캐릭터 오른쪽). bubbleSide: 말풍선이 붙는 쪽. null 이면 왼쪽 */
  characters: (CharacterWithOwner & { side: StandingSide | null; bubbleSide: StandingSide | null })[];
  category: LogCategory | null;
  /** 바로 앞 / 바로 뒤에 이어지는 로그 */
  prev: GalleryLogRef | null;
  next: GalleryLogRef | null;
  /** 올려 둔 스크립트 (없으면 null) */
  script: LogScriptRef | null;
};

export async function getLog(id: number): Promise<LogDetail | null> {
  const [log] = await sql<
    {
      id: number;
      space_id: number;
      title: string | null;
      log_date: string;
      created_by: number | null;
      secret: boolean;
      mode: LogMode;
      category: LogCategory | null;
      prev: GalleryLogRef | null;
      next: GalleryLogRef | null;
      script: LogScriptRef | null;
    }[]
  >`
    select l.id, l.space_id, l.title, to_char(l.log_date, 'YYYY-MM-DD') as log_date, l.created_by, l.secret, l.mode,
      ${logCategoryColumn()} as category, ${logScriptColumn()} as script,
      (select json_build_object('id', p.id, 'title', p.title, 'logDate', to_char(p.log_date, 'YYYY-MM-DD'), 'secret', p.secret)
        from logs p where p.id = l.prev_log_id) as prev,
      (select json_build_object('id', n.id, 'title', n.title, 'logDate', to_char(n.log_date, 'YYYY-MM-DD'), 'secret', n.secret)
        from logs n where n.prev_log_id = l.id) as next
    from logs l where l.id = ${id}`;
  if (!log) return null;
  const chars = await sql<(CharacterRow & { owner_id: number; owner_name: string; side: StandingSide | null; bubble_side: StandingSide | null })[]>`
    select c.id, coalesce(c.short_name, c.name) as name, c.avatar is not null as has_avatar, c.updated_at,
           c.owner_id, u.display_name as owner_name, lc.side, lc.bubble_side
    from log_characters lc
    join characters c on c.id = lc.character_id
    join users u on u.id = c.owner_id
    where lc.log_id = ${id}
    order by u.id, c.id`;
  return {
    id: log.id,
    spaceId: log.space_id,
    title: log.title,
    logDate: log.log_date,
    createdBy: log.created_by,
    secret: log.secret,
    mode: log.mode,
    characters: chars.map((r) => ({ ...toCharacterRef(r), ownerId: r.owner_id, ownerName: r.owner_name, side: r.side, bubbleSide: r.bubble_side })),
    category: log.category,
    prev: log.prev,
    next: log.next,
    script: log.script,
  };
}

// ---------- posts ----------

type PostRow = {
  id: number;
  log_id: number;
  kind: "character" | "narration";
  body: string;
  rev: number;
  author_id: number;
  created_at: Date;
  edited_at: Date | null;
  deleted_at: Date | null;
  character_id: number | null;
  character_name: string | null;
  character_has_avatar: boolean | null;
  character_updated_at: Date | null;
  dice: DiceResult | null;
  script: PostScript | null;
  bookmark: Bookmark | null;
  standing_image_id: number | null;
  avatar_image_id: number | null;
  standing_crop_x: number | null;
  page_id: number | null;
  links: BoardLink[];
};

const iso = (v: string) => new Date(v).toISOString();

function toBookmark(b: Bookmark): Bookmark {
  // json 안의 timestamptz 는 세션 시간대 문자열로 오므로 ISO(UTC) 로 맞춘다.
  return { ...b, createdAt: iso(b.createdAt), notes: b.notes.map((n) => ({ ...n, createdAt: iso(n.createdAt) })) };
}

function toPost(r: PostRow): Post {
  return {
    id: r.id,
    logId: r.log_id,
    kind: r.kind,
    body: r.deleted_at ? "" : r.body,
    rev: r.rev,
    authorId: r.author_id,
    createdAt: r.created_at.toISOString(),
    editedAt: r.edited_at?.toISOString() ?? null,
    deleted: r.deleted_at !== null,
    character:
      r.character_id !== null
        ? {
            id: r.character_id,
            name: r.character_name!,
            // 글에서 고른 프로필 이미지가 있으면 그것으로 바꿔 보여 준다.
            avatarUrl:
              r.avatar_image_id !== null
                ? characterImageUrl(r.avatar_image_id)
                : avatarUrl(r.character_id, !!r.character_has_avatar, r.character_updated_at!),
          }
        : null,
    dice: r.deleted_at ? null : r.dice,
    script: r.deleted_at ? null : r.script,
    bookmark: r.deleted_at || !r.bookmark ? null : toBookmark(r.bookmark),
    standingImageId: r.deleted_at ? null : r.standing_image_id,
    avatarImageId: r.deleted_at ? null : r.avatar_image_id,
    standingCropX: r.deleted_at ? null : r.standing_crop_x,
    pageId: r.page_id,
    links: r.deleted_at ? [] : r.links,
  };
}

const postColumns = () => sql`
  p.standing_image_id, p.avatar_image_id, p.page_id, p.links,
  (select ci.crop_x from character_images ci where ci.id = p.standing_image_id) as standing_crop_x,
  p.id, p.log_id, p.kind, p.body, p.rev, p.author_id, p.created_at, p.edited_at, p.deleted_at, p.dice, p.script,
  c.id as character_id, coalesce(c.short_name, c.name) as character_name,
  c.avatar is not null as character_has_avatar, c.updated_at as character_updated_at,
  (
    select json_build_object(
      'createdBy', b.created_by, 'createdByName', bu.display_name, 'createdAt', b.created_at,
      'notes', coalesce((
        select json_agg(json_build_object(
          'id', n.id, 'authorId', n.author_id, 'authorName', nu.display_name, 'body', n.body, 'createdAt', n.created_at,
          'reactions', ${reactionsOf("bookmark_note_id", "n")}
        ) order by n.id)
        from bookmark_notes n left join users nu on nu.id = n.author_id
        where n.post_id = b.post_id
      ), '[]'::json))
    from bookmarks b left join users bu on bu.id = b.created_by
    where b.post_id = p.id
  ) as bookmark`;

export const PAGE_SIZE = 100;

/**
 * 최신 글 PAGE_SIZE 개 (또는 beforeId 보다 이전 글), 오래된 순으로.
 * pageId: 그 채팅 페이지의 글만 (null = 기본 페이지). 주지 않으면 모든 페이지.
 */
export async function listPosts(logId: number, beforeId?: number, pageId?: number | null) {
  const rows = await sql<PostRow[]>`
    select ${postColumns()}
    from posts p left join characters c on c.id = p.character_id
    where p.log_id = ${logId} and p.deleted_at is null
      ${pageId === undefined ? sql`` : pageId === null ? sql`and p.page_id is null` : sql`and p.page_id = ${pageId}`}
      ${beforeId ? sql`and p.id < ${beforeId}` : sql``}
    order by p.id desc
    limit ${PAGE_SIZE + 1}`;
  const hasMore = rows.length > PAGE_SIZE;
  return { posts: rows.slice(0, PAGE_SIZE).reverse().map(toPost), hasMore };
}

/** rev 이후로 생성/수정/삭제된 글 전부 (삭제는 deleted=true 로 전달). */
export async function listChangesSince(logId: number, sinceRev: number) {
  const rows = await sql<PostRow[]>`
    select ${postColumns()}
    from posts p left join characters c on c.id = p.character_id
    where p.log_id = ${logId} and p.rev > ${sinceRev}
    order by p.rev`;
  return rows.map(toPost);
}

/** 책갈피가 꽂힌 글 전부 (아직 불러오지 않은 위쪽 구간 포함), 오래된 순으로. */
export async function listBookmarkedPosts(logId: number) {
  const rows = await sql<PostRow[]>`
    select ${postColumns()}
    from bookmarks bm
    join posts p on p.id = bm.post_id
    left join characters c on c.id = p.character_id
    where p.log_id = ${logId} and p.deleted_at is null
    order by p.id`;
  return rows.map(toPost);
}

export async function maxRev(logId: number) {
  const [r] = await sql<{ rev: number }[]>`select coalesce(max(rev), 0)::bigint as rev from posts where log_id = ${logId}`;
  return r.rev;
}

export async function getPost(id: number) {
  const [row] = await sql<PostRow[]>`
    select ${postColumns()}
    from posts p left join characters c on c.id = p.character_id
    where p.id = ${id}`;
  return row ? toPost(row) : null;
}

/** 로그의 링크 모아보기: 링크를 건 글들, 오래된 순으로 (모든 채팅 페이지) */
export async function listLogLinks(logId: number): Promise<LogLinkEntry[]> {
  return sql<LogLinkEntry[]>`
    select p.id as "postId", p.page_id as "pageId", p.kind, coalesce(c.short_name, c.name) as name,
           p.created_at as "createdAt", p.links
    from posts p left join characters c on c.id = p.character_id
    where p.log_id = ${logId} and p.deleted_at is null and p.links <> '[]'
    order by p.id`;
}
export type LogLinkEntry = {
  postId: number;
  pageId: number | null;
  kind: Post["kind"];
  /** 캐릭터 이름 (지문이면 null) */
  name: string | null;
  createdAt: string;
  links: BoardLink[];
};

/** 내보내기용: 지워지지 않은 글 전부, 오래된 순으로. */
export async function listAllPosts(logId: number) {
  const rows = await sql<PostRow[]>`
    select ${postColumns()}
    from posts p left join characters c on c.id = p.character_id
    where p.log_id = ${logId} and p.deleted_at is null
    order by p.id`;
  return rows.map(toPost);
}

export type LogExcerpt = LogSummary & {
  bookmarkCount: number;
  /** 직접 만든·개인 채팅 페이지(탭) 수. 기본 페이지는 세지 않는다 */
  pageCount: number;
  /** 공개한 핸드아웃 수 */
  handoutCount: number;
  /** 맨 앞의 글 몇 개 (미리보기용, 본문은 앞부분만) */
  head: { kind: Post["kind"]; name: string | null; body: string; dice: DiceResult | null }[];
};

/** 로그 목록 + 각 로그의 첫 글 몇 개. ids 가 없으면 전체 로그. */
export async function listLogExcerpts(ids: number[] | null, { headSize = 3, bodyChars = 200, limit = 500 } = {}): Promise<LogExcerpt[]> {
  if (ids?.length === 0) return [];
  const rows = await sql<
    {
      id: number;
      title: string | null;
      log_date: string;
      post_count: number;
      last_post_at: Date | null;
      bookmark_count: number;
      page_count: number;
      handout_count: number;
      head: LogExcerpt["head"];
    }[]
  >`
    select l.id, l.title, to_char(l.log_date, 'YYYY-MM-DD') as log_date,
      (select count(*)::int from posts p where p.log_id = l.id and p.deleted_at is null) as post_count,
      (select max(p.created_at) from posts p where p.log_id = l.id and p.deleted_at is null) as last_post_at,
      (select count(*)::int from bookmarks b join posts p on p.id = b.post_id
        where p.log_id = l.id and p.deleted_at is null) as bookmark_count,
      (select count(*)::int from log_pages g where g.log_id = l.id) as page_count,
      (select count(*)::int from log_handouts h where h.log_id = l.id and h.published_at is not null) as handout_count,
      coalesce((
        select json_agg(json_build_object('kind', h.kind, 'name', h.name, 'body', h.body, 'dice', h.dice) order by h.id)
        from (
          select p.id, p.kind, left(p.body, ${bodyChars}) as body, p.dice, coalesce(c.short_name, c.name) as name
          from posts p left join characters c on c.id = p.character_id
          where p.log_id = l.id and p.deleted_at is null
          order by p.id
          limit ${headSize}
        ) h
      ), '[]'::json) as head
    from logs l
    ${ids ? sql`where l.id in ${sql(ids)}` : sql``}
    order by l.log_date desc, l.id desc
    limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    logDate: r.log_date,
    postCount: r.post_count,
    lastPostAt: r.last_post_at?.toISOString() ?? null,
    bookmarkCount: r.bookmark_count,
    pageCount: r.page_count,
    handoutCount: r.handout_count,
    head: r.head,
  }));
}

// ---------- character images ----------

/** 캐릭터들의 추가 이미지 목록 (이미지 데이터 제외), 등록 순으로. */
export async function listCharacterImages(characterIds: number[]): Promise<Map<number, CharacterImage[]>> {
  const map = new Map<number, CharacterImage[]>();
  if (characterIds.length === 0) return map;
  const rows = await sql<{ id: number; character_id: number; kind: CharacterImage["kind"]; keyword: string; crop_x: number }[]>`
    select id, character_id, kind, keyword, crop_x from character_images
    where character_id in ${sql(characterIds)}
    order by character_id, kind, id`;
  for (const r of rows) {
    const list = map.get(r.character_id) ?? [];
    list.push({ id: r.id, kind: r.kind, keyword: r.keyword, cropX: r.crop_x });
    map.set(r.character_id, list);
  }
  return map;
}

// ---------- gallery ----------

/**
 * 한 갤러리 게시판(spaceId)의 이미지 전체(또는 한 로그에 이어진 것 / 한 태그가 붙은 것만). 최근에 올린 순.
 * hideBlurred: 가린(미리보기 필터) 게시물을 뺀다 (허용받지 못한 방문자용).
 */
export async function listGalleryImages(
  spaceId: number,
  filter: { logId?: number; tagId?: number; hideBlurred?: boolean } = {},
): Promise<GalleryItem[]> {
  const { logId, tagId, hideBlurred = false } = filter; // logId·tagId 는 둘 중 하나만 건다
  const rows = await sql<
    {
      id: number;
      caption: string | null;
      blur: boolean;
      photos: GalleryPhoto[];
      uploaded_by: number | null;
      uploader_name: string | null;
      created_at: Date;
      logs: GalleryLogRef[];
      tags: GalleryTag[];
      reactions: GalleryItem["reactions"];
      secret: boolean;
      has_password: boolean;
    }[]
  >`
    select g.id, g.caption, g.blur, g.secret, g.secret_password is not null as has_password, g.uploaded_by, u.display_name as uploader_name, g.created_at,
      coalesce((
        select json_agg(json_build_object('id', p.id, 'width', p.width, 'height', p.height) order by p.position, p.id)
        from gallery_photos p where p.image_id = g.id
      ), '[]'::json) as photos,
      coalesce((
        select json_agg(json_build_object('id', l.id, 'title', l.title, 'logDate', to_char(l.log_date, 'YYYY-MM-DD'), 'secret', l.secret)
                        order by l.log_date desc, l.id desc)
        from gallery_image_logs gl join logs l on l.id = gl.log_id
        where gl.image_id = g.id
      ), '[]'::json) as logs,
      coalesce((
        select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.name)
        from gallery_image_tags gt join gallery_tags t on t.id = gt.tag_id
        where gt.image_id = g.id
      ), '[]'::json) as tags,
      ${reactionsOf("gallery_image_id", "g")} as reactions
    from gallery_images g
    left join users u on u.id = g.uploaded_by
    where g.space_id = ${spaceId} and (${!hideBlurred} or not g.blur)
    ${logId !== undefined ? sql`and exists (select 1 from gallery_image_logs gl where gl.image_id = g.id and gl.log_id = ${logId})`
      : tagId !== undefined ? sql`and exists (select 1 from gallery_image_tags gt where gt.image_id = g.id and gt.tag_id = ${tagId})` : sql``}
    order by g.created_at desc, g.id desc`;
  return rows.map((r) => ({
    id: r.id,
    caption: r.caption,
    blur: r.blur,
    photos: r.photos,
    uploaderId: r.uploaded_by,
    uploaderName: r.uploader_name,
    createdAt: r.created_at.toISOString(),
    logs: r.logs,
    tags: r.tags,
    reactions: r.reactions,
    secret: r.secret,
    hasPassword: r.has_password,
  }));
}

/** 로그 화면 제목 옆에 쌓아 둘 섬네일. 먼저 이어 둔 것이 맨 위. hideBlurred 면 가린 게시물을 뺀다. */
export async function listLogGallery(logId: number, hideBlurred = false): Promise<GalleryThumb[]> {
  return sql<GalleryThumb[]>`
    select g.id, g.caption, g.blur, g.secret,
      coalesce((
        select json_agg(json_build_object('id', p.id, 'width', p.width, 'height', p.height) order by p.position, p.id)
        from gallery_photos p where p.image_id = g.id
      ), '[]'::json) as photos
    from gallery_image_logs gl join gallery_images g on g.id = gl.image_id
    where gl.log_id = ${logId} and (${!hideBlurred} or not g.blur)
    order by g.created_at desc, g.id desc`;
}

/** 고를 로그 목록. spaceId 를 주면 그 게시판 로그만 (앞 로그 고르기), 없으면 전부 (갤러리에서 이어 붙이기) */
export async function listLogRefs(spaceId?: number): Promise<GalleryLogRef[]> {
  return sql<GalleryLogRef[]>`
    select id, title, to_char(log_date, 'YYYY-MM-DD') as "logDate", secret from logs
    ${spaceId !== undefined ? sql`where space_id = ${spaceId}` : sql``}
    order by log_date desc, id desc`;
}

/** 한 갤러리 게시판에서 지금까지 만든 태그 전부 (붙은 이미지가 없어도 남는다) */
export async function listGalleryTags(spaceId: number): Promise<GalleryTag[]> {
  return sql<GalleryTag[]>`select id, name from gallery_tags where space_id = ${spaceId} order by name`;
}

// ---------- documents ----------

// 모듈을 읽을 때 sql`` 을 부르면 그 자리에서 DB 연결을 만들어, DATABASE_URL 이 없는 빌드가 실패한다. 쿼리할 때 만든다.
const documentColumns = () => sql`
  d.id, d.space_id as "spaceId", d.title, d.secret, d.secret_password is not null as "hasPassword", d.kind, d.size, d.uploaded_by as "uploaderId", u.display_name as "uploaderName",
  ${thumbColumn("document", "d.id")} as "thumbId",
  (select count(*)::int from document_memo_comments c join document_memos m on m.id = c.memo_id where m.document_id = d.id) as "commentCount",
  (select count(*)::int from document_memos m where m.document_id = d.id) as "memoCount",
  to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt"`;

/** 한 문서 게시판(spaceId)에 올린 PDF·txt·HTML 목록 (파일 내용은 빼고). 최근에 올린 순. */
export async function listDocuments(spaceId: number): Promise<DocumentItem[]> {
  return sql<DocumentItem[]>`
    select ${documentColumns()} from documents d left join users u on u.id = d.uploaded_by
    where d.space_id = ${spaceId}
    order by d.created_at desc, d.id desc`;
}

export async function getDocument(id: number): Promise<DocumentItem | null> {
  const [row] = await sql<DocumentItem[]>`
    select ${documentColumns()} from documents d left join users u on u.id = d.uploaded_by where d.id = ${id}`;
  return row ?? null;
}

/** txt·HTML 문서의 내용. 올릴 때 UTF-8 로 바꿔 저장한다 (documents/actions.ts). */
export async function getDocumentText(id: number): Promise<string | null> {
  const [row] = await sql<{ text: string }[]>`select convert_from(file, 'UTF8') as text from documents where id = ${id}`;
  return row?.text ?? null;
}
