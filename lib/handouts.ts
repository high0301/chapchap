import "server-only";
import { sql } from "./db";
import { normalizeGallery, renderPdfImage } from "./gallery-image";
import { HttpError } from "./http";
import { sniffImage } from "./image";
import { notifyMeta } from "./realtime";
import { readBoardLinks } from "./board-links";
import { GALLERY_MAX_MB, HANDOUT_BODY_MAX, HANDOUT_TITLE_MAX, HANDOUTS_MAX, LOG_LINKS_MAX, type BoardLink, type Handout } from "./types";

// 로그의 핸드아웃: 제목 + 그림(선택) + 설명. 회원은 누구나 올리고 고칠 수 있고, 방문자는 읽기만 한다.
// 처음 올리면 올린 사람에게만 보이고(published_at null), 공개하면 모두에게 보인다. 올린 사람은 다시 숨길 수 있다.
// 보이지 않는 핸드아웃은 목록·그림·고치기·지우기 모두 없는 것으로 다룬다.

/** 내보내기(PDF)용: 공개한 핸드아웃과 그림(JPEG). 숨겨 둔 것은 담지 않는다. */
export async function listHandoutsForExport(logId: number) {
  const rows = await sql<
    { title: string; body: string; image: Buffer | null; links: BoardLink[]; created_by_name: string | null; updated_at: Date }[]
  >`
    select h.title, h.body, h.image, h.links, u.display_name as created_by_name, h.updated_at
    from log_handouts h left join users u on u.id = h.created_by
    where h.log_id = ${logId} and h.published_at is not null
    order by h.id`;
  return Promise.all(
    rows.map(async (r) => ({
      title: r.title,
      body: r.body,
      image: r.image ? await renderPdfImage(r.image) : null,
      links: r.links,
      createdByName: r.created_by_name,
      updatedAt: r.updated_at.toISOString(),
    })),
  );
}
export type ExportHandout = Awaited<ReturnType<typeof listHandoutsForExport>>[number];

/** userId(방문자는 null)에게 보이는 핸드아웃만 */
const visibleTo = (userId: number | null) =>
  userId === null ? sql`h.published_at is not null` : sql`(h.published_at is not null or h.created_by = ${userId})`;

/** 스크립트 사용법은 늘 공개된 채로 둔다: 고치기·숨기기·지우기에서 뺀다 (lib/scripts.ts 가 바꾸거나 지운다) */
const notGuide = () => sql`h.script_role is distinct from 'guide'`;

type Row = {
  id: number;
  title: string;
  body: string;
  has_image: boolean;
  image_width: number | null;
  image_height: number | null;
  links: BoardLink[];
  created_by: number | null;
  created_by_name: string | null;
  updated_at: Date;
  published: boolean;
  unread: boolean;
  mine: boolean;
  fixed: boolean;
};

function toHandout(r: Row): Handout {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    image:
      r.has_image && r.image_width && r.image_height
        ? { width: r.image_width, height: r.image_height, v: r.updated_at.getTime() }
        : null,
    links: r.links,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    updatedAt: r.updated_at.toISOString(),
    published: r.published,
    unread: r.unread,
    mine: r.mine,
    fixed: r.fixed,
  };
}

/** userId: 보는 회원 (방문자는 null) */
export async function listHandouts(logId: number, userId: number | null): Promise<Handout[]> {
  const rows = await sql<Row[]>`
    select h.id, h.title, h.body, h.image is not null as has_image, h.image_width, h.image_height, h.links,
           h.created_by, u.display_name as created_by_name, h.updated_at,
           h.published_at is not null as published,
           h.script_role is not distinct from 'guide' as fixed,
           ${userId === null ? sql`false` : sql`h.created_by is not distinct from ${userId}`} as mine,
           ${
             userId === null
               ? sql`false`
               : sql`(h.published_at is not null and h.created_by is distinct from ${userId}
                      and not exists (select 1 from log_handout_reads r where r.handout_id = h.id and r.user_id = ${userId}))`
           } as unread
    from log_handouts h left join users u on u.id = h.created_by
    where h.log_id = ${logId} and ${visibleTo(userId)}
    order by h.id`;
  return rows.map(toHandout);
}

export async function getHandoutImage(logId: number, id: number, userId: number | null) {
  const [row] = await sql<{ image: Buffer | null }[]>`
    select h.image from log_handouts h where h.id = ${id} and h.log_id = ${logId} and ${visibleTo(userId)}`;
  return row?.image ?? null;
}

export type HandoutInput = {
  title: string;
  body: string;
  /** undefined: 그대로 · null: 지움 · 값: 새 그림 */
  image?: { data: Buffer; width: number; height: number } | null;
  links: BoardLink[];
  /** 저장하면서 공개한다. (꺼도 이미 공개한 것을 숨기지는 않는다. 숨기기는 setHandoutPublished) */
  publish: boolean;
};

/** multipart 폼(title, body, links(JSON), image, removeImage, publish)을 읽어 검사한다. */
export async function readHandoutForm(form: FormData): Promise<HandoutInput> {
  const title = String(form.get("title") ?? "").replace(/\s+/g, " ").trim();
  if (!title) throw new HttpError(400, "제목을 쓰세요.");
  if (title.length > HANDOUT_TITLE_MAX) throw new HttpError(400, `제목은 ${HANDOUT_TITLE_MAX}자까지 쓸 수 있습니다.`);
  const body = String(form.get("body") ?? "").replace(/\r\n?/g, "\n").replace(/\s+$/, "");
  if (body.length > HANDOUT_BODY_MAX) throw new HttpError(400, `설명은 ${HANDOUT_BODY_MAX}자까지 쓸 수 있습니다.`);
  const publish = form.get("publish") === "1";
  const l = readBoardLinks(form.get("links"), LOG_LINKS_MAX);
  if ("error" in l) throw new HttpError(400, l.error);
  const links = l.links;

  const file = form.get("image");
  if (file instanceof File && file.size > 0) {
    if (file.size > GALLERY_MAX_MB * 1024 * 1024) throw new HttpError(400, `그림은 ${GALLERY_MAX_MB}MB 이하만 올릴 수 있습니다.`);
    const raw = Buffer.from(await file.arrayBuffer());
    if (!sniffImage(raw)) throw new HttpError(400, "PNG, JPG, WEBP, GIF 그림만 올릴 수 있습니다.");
    try {
      return { title, body, links, publish, image: await normalizeGallery(raw) };
    } catch {
      throw new HttpError(400, "그림을 읽을 수 없습니다.");
    }
  }
  return { title, body, links, publish, image: form.get("removeImage") === "1" ? null : undefined };
}

export async function createHandout(userId: number, logId: number, input: HandoutInput) {
  await sql.begin(async (tx) => {
    const [log] = await tx`select id from logs where id = ${logId} for update`;
    if (!log) throw new HttpError(404, "로그를 찾을 수 없습니다.");
    const [{ count }] = await tx<{ count: number }[]>`select count(*)::int as count from log_handouts where log_id = ${logId}`;
    if (count >= HANDOUTS_MAX) throw new HttpError(400, `핸드아웃은 ${HANDOUTS_MAX}개까지 올릴 수 있습니다.`);
    const img = input.image ?? null;
    await tx`
      insert into log_handouts (log_id, title, body, links, image, image_width, image_height, created_by, published_at)
      values (${logId}, ${input.title}, ${input.body}, ${tx.json(input.links)}, ${img?.data ?? null}, ${img?.width ?? null}, ${img?.height ?? null}, ${userId},
              ${input.publish ? sql`now()` : null})`;
  });
  await notifyMeta(logId, "handouts");
}

export async function updateHandout(userId: number, logId: number, id: number, input: HandoutInput) {
  const img = input.image;
  const rows = await sql`
    update log_handouts h set title = ${input.title}, body = ${input.body}, links = ${sql.json(input.links)}, updated_at = now()
      ${img === undefined ? sql`` : sql`, image = ${img?.data ?? null}, image_width = ${img?.width ?? null}, image_height = ${img?.height ?? null}`}
      ${input.publish ? sql`, published_at = coalesce(h.published_at, now())` : sql``}
    where h.id = ${id} and h.log_id = ${logId} and ${visibleTo(userId)} and ${notGuide()}
    returning h.id`;
  if (rows.length === 0) throw new HttpError(404, "핸드아웃을 찾을 수 없습니다.");
  await notifyMeta(logId, "handouts");
}

/**
 * 공개하기 / 다시 숨기기. 공개하면 다른 사람 화면에 바로 팝업으로 뜬다.
 * 숨기기는 올린 사람만 한다 (남이 숨기면 그 사람에게서도 사라진다). 숨기면 확인 기록을 지워서 다시 공개할 때 또 팝업으로 뜬다.
 */
export async function setHandoutPublished(userId: number, logId: number, id: number, published: boolean) {
  const rows = published
    ? await sql`
        update log_handouts h set published_at = coalesce(h.published_at, now())
        where h.id = ${id} and h.log_id = ${logId} and ${visibleTo(userId)}
        returning h.id`
    : await sql.begin(async (tx) => {
        const hidden = await tx`
          update log_handouts h set published_at = null
          where h.id = ${id} and h.log_id = ${logId} and h.created_by = ${userId} and ${notGuide()}
          returning h.id`;
        if (hidden.length) await tx`delete from log_handout_reads where handout_id = ${id}`;
        return hidden;
      });
  if (rows.length === 0) throw new HttpError(404, published ? "핸드아웃을 찾을 수 없습니다." : "올린 사람만 숨길 수 있습니다.");
  await notifyMeta(logId, "handouts");
}

/** 공개된 핸드아웃을 열어 봤다 (알림 표시를 끈다) */
export async function markHandoutRead(userId: number, logId: number, id: number) {
  await sql`
    insert into log_handout_reads (handout_id, user_id)
    select h.id, ${userId}::int from log_handouts h
    where h.id = ${id} and h.log_id = ${logId} and h.published_at is not null
    on conflict do nothing`;
}

export async function deleteHandout(userId: number, logId: number, id: number) {
  const rows = await sql`delete from log_handouts h where h.id = ${id} and h.log_id = ${logId} and ${visibleTo(userId)} and ${notGuide()} returning h.id`;
  if (rows.length === 0) throw new HttpError(404, "핸드아웃을 찾을 수 없습니다.");
  await notifyMeta(logId, "handouts");
}
