import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Viewer } from "./auth";
import { sql } from "./db";
import { HttpError } from "./http";
import type { ListType } from "./list-type";
import { menuTarget, type MenuTarget } from "./site-settings-shared";

/*
  배포용: 게시판(space). 같은 종류의 게시판을 여러 개 만들 수 있고, 사이드바 메뉴는 숨기지 않은 게시판을 순서대로 보여 준다.
  목록 화면은 ?s=<게시판 id> 로 어느 게시판인지 받는다. 없으면 그 종류의 기본 게시판(처음 만든 것).
*/

export type SpaceKind = MenuTarget;
export type Space = { id: number; kind: SpaceKind; label: string; position: number; hidden: boolean; listType: ListType };

/** 이름이 비었으면 종류의 기본 이름 */
export const spaceName = (s: Pick<Space, "kind" | "label">) => s.label || menuTarget(s.kind).label;

/** 게시판 목록 주소. 기본 게시판은 ?s= 없이 (예전 주소 그대로) */
export function spaceHref(s: Pick<Space, "id" | "kind">, defaults: Map<SpaceKind, number>) {
  const base = menuTarget(s.kind).href;
  return defaults.get(s.kind) === s.id ? base : `${base}?s=${s.id}`;
}

/** 모든 게시판 (메뉴 순서). 요청마다 한 번 읽는다. */
export const listSpaces = cache(async (): Promise<Space[]> => {
  return sql<Space[]>`select id, kind, label, position, hidden, list_type as "listType" from spaces order by position, id`;
});

/** 종류마다 기본 게시판(가장 먼저 만든 것) id */
export async function defaultSpaces() {
  const map = new Map<SpaceKind, number>();
  for (const s of [...(await listSpaces())].sort((a, b) => a.id - b.id)) {
    if (!map.has(s.kind)) map.set(s.kind, s.id);
  }
  return map;
}

/**
 * 목록 화면이 받은 ?s= 를 게시판으로. 없거나 다른 종류면 그 종류의 기본 게시판.
 * 그 종류 게시판이 하나도 없으면 null (Settings 에서 모두 지운 경우).
 */
export async function resolveSpace(kind: SpaceKind, raw: unknown): Promise<Space | null> {
  const spaces = await listSpaces();
  const id = typeof raw === "string" && /^\d{1,9}$/.test(raw) ? Number(raw) : null;
  const picked = id !== null ? spaces.find((s) => s.id === id && s.kind === kind) : undefined;
  if (picked) return picked;
  const defaults = await defaultSpaces();
  const fallback = defaults.get(kind);
  return spaces.find((s) => s.id === fallback) ?? null;
}

/** 게시판 id 가 그 종류의 게시판인지 (서버 액션에서 폼으로 받은 값을 믿기 전에 확인) */
export async function checkSpace(kind: SpaceKind, raw: unknown): Promise<number | null> {
  const id = typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await sql<{ id: number }[]>`select id from spaces where id = ${id} and kind = ${kind}`;
  return row?.id ?? null;
}

/** 게시판에 담긴 것 개수 (비어 있을 때만 지우거나 종류를 바꿀 수 있다) */
export async function spaceItemCounts(): Promise<Map<number, number>> {
  const rows = await sql<{ space_id: number; n: number }[]>`
    select space_id, count(*)::int as n from (
      select space_id from logs
      union all select space_id from gallery_images
      union all select space_id from documents
      union all select space_id from board_posts
      union all select space_id from world_posts
    ) t group by space_id`;
  return new Map(rows.map((r) => [r.space_id, r.n]));
}

// ---------- 방문자: 게시판마다 열람 허용 ----------
// 종류(로그·갤러리 …) 단위 검사(requireViewer, viewerRoute)를 먼저 하고, 여기서 게시판 단위로 한 번 더 거른다.

/** 이 게시판을 볼 수 있는지 (회원은 항상) */
export const canViewSpace = (viewer: Viewer, spaceId: number) =>
  viewer.kind === "member" || viewer.spaceIds.includes(spaceId);

/**
 * 목록 화면용 resolveSpace. 방문자는 열어 둔 게시판 중에서 고른다:
 * ?s= 가 열린 게시판이면 그것, 아니면 그 종류에서 열린 첫 게시판(메뉴 순서). 하나도 없으면 홈으로 보낸다.
 */
export async function resolveViewerSpace(viewer: Viewer, kind: SpaceKind, raw: unknown): Promise<Space | null> {
  const space = await resolveSpace(kind, raw);
  if (viewer.kind === "member" || (space && canViewSpace(viewer, space.id))) return space;
  const id = typeof raw === "string" && /^\d{1,9}$/.test(raw) ? Number(raw) : null;
  const open = (await listSpaces()).filter((s) => s.kind === kind && canViewSpace(viewer, s.id));
  const picked = open.find((s) => s.id === id) ?? open.find((s) => !s.hidden) ?? open[0];
  if (!picked) redirect("/home");
  return picked;
}

/** 글·문서·이미지가 든 게시판 id 를 찾는 쿼리 (없는 글이면 빈 결과) */
const ITEM_SPACE = {
  log: (id: number) => sql<{ space_id: number }[]>`select space_id from logs where id = ${id}`,
  documents: (id: number) => sql<{ space_id: number }[]>`select space_id from documents where id = ${id}`,
  board: (id: number) => sql<{ space_id: number }[]>`select space_id from board_posts where id = ${id}`,
  world: (id: number) => sql<{ space_id: number }[]>`select space_id from world_posts where id = ${id}`,
  gallery: (id: number) => sql<{ space_id: number }[]>`select space_id from gallery_images where id = ${id}`,
  worldImage: (id: number) => sql<{ space_id: number }[]>`
    select p.space_id from world_images i join world_posts p on p.id = i.post_id where i.id = ${id}`,
  // 갤러리 사진은 그 갤러리 게시판에서도, 이어 붙인 로그에서도 보인다
  galleryPhoto: (id: number) => sql<{ space_id: number }[]>`
    select g.space_id from gallery_photos p join gallery_images g on g.id = p.image_id where p.id = ${id}
    union all
    select l.space_id from gallery_photos p
      join gallery_image_logs gl on gl.image_id = p.image_id join logs l on l.id = gl.log_id
    where p.id = ${id}`,
} as const;
export type ItemKind = keyof typeof ITEM_SPACE;

/** 방문자가 이 글을 볼 수 있는지. 회원이거나 글이 없으면 true (없는 글은 원래 처리대로 404). */
/** 글·문서·이미지가 든 게시판 id (없는 글이면 null) */
export async function itemSpaceId(kind: ItemKind, id: number) {
  const [row] = await ITEM_SPACE[kind](id);
  return row?.space_id ?? null;
}

export async function canViewItem(viewer: Viewer, kind: ItemKind, id: number) {
  if (viewer.kind === "member") return true;
  const rows = await ITEM_SPACE[kind](id);
  return rows.length === 0 || rows.some((r) => canViewSpace(viewer, r.space_id));
}

/** 글 화면용: 닫힌 게시판의 글에 들어온 방문자는 홈으로 */
export async function requireItemAccess(viewer: Viewer, kind: ItemKind, id: number) {
  if (!(await canViewItem(viewer, kind, id))) redirect("/home");
}

/** API 용: 닫힌 게시판의 글은 없는 것처럼 404 */
export async function assertItemAccess(viewer: Viewer, kind: ItemKind, id: number) {
  if (!(await canViewItem(viewer, kind, id))) throw new HttpError(404, "Not found");
}
