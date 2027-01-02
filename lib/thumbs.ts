import "server-only";
import { cookies } from "next/headers";
import sharp from "sharp";
import type { TransactionSql } from "postgres";
import { sql } from "./db";
import { sniffImage } from "./image";
import { THUMB_FIELD, THUMB_MAX_MB, type ListKind, type ListType } from "./list-type";
import { itemSpaceId, listSpaces } from "./spaces";
import { parseThumbCols, thumbColsCookie, type ThumbColsState } from "./thumb-cols";

// 섬네일 리스트 타입의 글 섬네일 (post_thumbs). 글 하나에 한 장.

const COLUMN: Record<ListKind, string> = {
  log: "log_id",
  board: "board_post_id",
  world: "world_post_id",
  document: "document_id",
};

/** 글 종류 → 게시판 종류 (spaces.kind, 방문자 메뉴) */
export const THUMB_SPACE_KIND = { log: "log", board: "board", world: "world", document: "documents" } as const satisfies Record<ListKind, string>;

async function listTypeOf(spaceId: number): Promise<ListType> {
  return (await listSpaces()).find((s) => s.id === spaceId)?.listType ?? "basic";
}

/** 이 게시판(space)이 섬네일 리스트(가로·세로타입)인지 */
export async function isThumbList(spaceId: number) {
  return (await listTypeOf(spaceId)) !== "basic";
}

/** 새 글은 올릴 게시판, 고칠 때는 그 글. (둘 다 숫자라 헷갈리지 않게 이름을 붙여 받는다) */
type ThumbTarget = { spaceId: number } | { postId: number };

async function targetIsThumbList(kind: ListKind, target: ThumbTarget) {
  const spaceId = "spaceId" in target ? target.spaceId : await itemSpaceId(THUMB_SPACE_KIND[kind], target.postId);
  return spaceId !== null && isThumbList(spaceId);
}

/** 섬네일 리스트면 그 모양과 이 브라우저에서 고른 열 수, 아니면 null (기본 목록) */
export async function getThumbList(spaceId: number): Promise<ThumbColsState | null> {
  const type = await listTypeOf(spaceId);
  if (type === "basic") return null;
  const layout = type === "thumb-v" ? "card" : "row";
  return { board: spaceId, layout, initial: parseThumbCols((await cookies()).get(thumbColsCookie(spaceId))?.value, layout) };
}

/** 목록 쿼리에 넣는 섬네일 id (없으면 null). idColumn 은 글 id 열 (예: "p.id") */
export const thumbColumn = (kind: ListKind, idColumn: string) =>
  sql`(select th.id from post_thumbs th where ${sql(`th.${COLUMN[kind]}`)} = ${sql(idColumn)})`;

export async function getThumbId(kind: ListKind, postId: number): Promise<number | null> {
  const [row] = await sql<{ id: number }[]>`select id from post_thumbs where ${sql(COLUMN[kind])} = ${postId}`;
  return row?.id ?? null;
}

/** 섬네일 칸에 줄 값: 섬네일 리스트가 아니면 undefined (칸을 그리지 않는다) */
export async function thumbFieldOf(kind: ListKind, target: ThumbTarget): Promise<{ id: number | null } | undefined> {
  if (!(await targetIsThumbList(kind, target))) return undefined;
  return { id: "postId" in target ? await getThumbId(kind, target.postId) : null };
}

/**
 * 글쓰기/수정 폼의 섬네일. 섬네일 리스트인 게시판에서는 꼭 있어야 한다.
 * image 가 null 이면 바꿀 것이 없다 (기본 타입이거나, 고치면서 이미 있는 섬네일을 그대로 둘 때).
 */
export async function readThumbForm(
  form: FormData,
  kind: ListKind,
  target: ThumbTarget,
): Promise<{ image: Buffer | null } | { error: string }> {
  if (!(await targetIsThumbList(kind, target))) return { image: null };
  const file = form.get(THUMB_FIELD);
  if (!(file instanceof File) || file.size === 0) {
    if ("postId" in target && (await getThumbId(kind, target.postId)) !== null) return { image: null };
    return { error: "섬네일 이미지를 올려 주세요." };
  }
  if (file.size > THUMB_MAX_MB * 1024 * 1024) return { error: `섬네일은 ${THUMB_MAX_MB}MB 이하만 올릴 수 있습니다.` };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(raw)) return { error: "섬네일은 PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다." };
  try {
    return { image: await normalizeThumb(raw) };
  } catch {
    return { error: "섬네일 이미지를 읽을 수 없습니다." };
  }
}

/** 목록에 작게 보이므로 비율을 유지한 채 800px 안으로 줄여 WebP 로 저장한다. 메타데이터는 버린다. */
function normalizeThumb(input: Buffer) {
  return sharp(input, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize(800, 800, { fit: "inside", withoutEnlargement: true, kernel: "lanczos3" })
    .webp({ quality: 88, alphaQuality: 100 })
    .toBuffer();
}

/** 글을 저장하는 트랜잭션 안에서 섬네일을 바꿔 넣는다. image 가 null 이면 그대로 둔다. */
export async function saveThumb(tx: TransactionSql, kind: ListKind, postId: number, image: Buffer | null) {
  if (image === null) return;
  const column = COLUMN[kind];
  await tx`delete from post_thumbs where ${tx(column)} = ${postId}`;
  await tx`insert into post_thumbs (${tx(column)}, image) values (${postId}, ${image})`;
}

/** 섬네일이 어느 글의 것인지 (이미지를 주기 전 권한 확인용) */
export async function findThumb(id: number): Promise<{ kind: ListKind; postId: number } | null> {
  const [row] = await sql<Record<string, number | null>[]>`
    select log_id, board_post_id, world_post_id, document_id from post_thumbs where id = ${id}`;
  if (!row) return null;
  for (const kind of Object.keys(COLUMN) as ListKind[]) {
    const postId = row[COLUMN[kind]];
    if (postId !== null) return { kind, postId };
  }
  return null;
}
