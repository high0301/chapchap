"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isListType, LIST_SPACE_KINDS, type ListType } from "@/lib/list-type";
import { MENU_LABEL_MAX, MENU_TARGETS, type MenuTarget } from "@/lib/site-settings-shared";
import { spaceItemCounts, type Space } from "@/lib/spaces";
import { deleteAsset, isSvg, MENU_ICON_MAX_BYTES, menuIconKey, menuIconVersions, normalizeMenuIcon, saveAsset } from "@/lib/site-settings";
import { sniffImage } from "@/lib/image";

/*
  배포용: 게시판(space) 관리. 사이드바 메뉴 = 숨기지 않은 게시판을 순서대로.
  누구나 바꿀 수 있는 공용 설정이다 (다른 Settings 처럼).
*/

const isKind = (v: unknown): v is MenuTarget => MENU_TARGETS.some((t) => t.key === v);
const cleanLabel = (v: unknown) => (typeof v === "string" ? v.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, MENU_LABEL_MAX) : "");

/**
 * 메뉴 구성 저장. visible: 메뉴에 보일 게시판을 순서대로 (이름, 종류). 목록에 없는 게시판은 숨긴다(글은 그대로).
 * 종류는 비어 있는 게시판만 바꿀 수 있다 (담긴 글이 다른 종류의 글이 되면 안 되므로).
 */
export async function saveSpaces(visible: { id: number; label: string; kind: string }[]): Promise<{ error?: string }> {
  await requireUser();
  if (!Array.isArray(visible) || visible.length === 0) return { error: "메뉴에 게시판을 하나 이상 남겨 주세요." };
  const counts = await spaceItemCounts();
  const existing = await sql<{ id: number; kind: MenuTarget }[]>`select id, kind from spaces`;
  const byId = new Map(existing.map((s) => [s.id, s]));
  const seen = new Set<number>();
  for (const v of visible) {
    const cur = byId.get(Number(v?.id));
    if (!cur || seen.has(cur.id) || !isKind(v.kind)) return { error: "잘못된 요청입니다. 새로 고친 뒤 다시 해 주세요." };
    if (v.kind !== cur.kind && (counts.get(cur.id) ?? 0) > 0) return { error: "글이 있는 게시판은 종류를 바꿀 수 없습니다." };
    seen.add(cur.id);
  }
  await sql.begin(async (tx) => {
    await tx`update spaces set hidden = true where id <> all(${[...seen]}::int[])`;
    for (const [i, v] of visible.entries()) {
      await tx`update spaces set label = ${cleanLabel(v.label)}, kind = ${v.kind},
        list_type = case when kind = ${v.kind} then list_type else 'basic' end, position = ${i}, hidden = false where id = ${v.id}`;
    }
  });
  refresh();
  return {};
}

/** 새 게시판을 만들어 메뉴 맨 끝에 넣는다. */
export async function createSpace(kind: string, label: string): Promise<{ error?: string; space?: Space }> {
  await requireUser();
  if (!isKind(kind)) return { error: "게시판 종류를 고르세요." };
  const [space] = await sql<Space[]>`
    insert into spaces (kind, label, position)
    values (${kind}, ${cleanLabel(label)}, (select coalesce(max(position), -1) + 1 from spaces))
    returning id, kind, label, position, hidden, list_type as "listType"`;
  refresh();
  return { space };
}

/** 게시판 하나의 목록 타입 (로그·아카이브·월드·문서 게시판만). */
export async function saveListType(id: number, type: ListType): Promise<{ error?: string }> {
  await requireUser();
  if (!Number.isInteger(id) || !isListType(type)) return { error: "잘못된 요청입니다." };
  const res = await sql`update spaces set list_type = ${type} where id = ${id} and kind = any(${[...LIST_SPACE_KINDS]})`;
  if (res.count === 0) return { error: "게시판을 찾을 수 없습니다. 새로 고친 뒤 다시 해 주세요." };
  refresh();
  return {};
}

/** 비어 있는 게시판만 아주 지운다 (글이 있는 게시판은 메뉴에서 숨기기만 한다). */
export async function deleteSpace(id: number): Promise<{ error?: string }> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  if (((await spaceItemCounts()).get(id) ?? 0) > 0) return { error: "글이 있는 게시판은 지울 수 없습니다. 메뉴에서 숨겨 주세요." };
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from spaces where hidden = false and id <> ${id}`;
  if (n === 0) return { error: "메뉴에 게시판을 하나 이상 남겨 주세요." };
  await sql`delete from spaces where id = ${id}`;
  await deleteAsset(menuIconKey(id));
  refresh();
  return {};
}

// ---------- 메뉴 아이콘 ----------

/** 게시판의 메뉴 아이콘을 올린다 (SVG·PNG·JPG·WEBP·GIF). 테마 세부 편집에서 메뉴를 아이콘으로 고르면 쓰인다. */
export async function uploadMenuIcon(form: FormData): Promise<{ error?: string; version?: number }> {
  await requireUser();
  const id = Number(form.get("id"));
  const file = form.get("icon");
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  const [space] = await sql<{ id: number }[]>`select id from spaces where id = ${id}`;
  if (!space) return { error: "게시판을 찾을 수 없습니다. 새로 고친 뒤 다시 해 주세요." };
  if (!(file instanceof File) || file.size === 0) return { error: "아이콘 파일을 고르세요." };
  if (file.size > MENU_ICON_MAX_BYTES) return { error: "아이콘은 512KB 이하만 올릴 수 있습니다." };
  const raw = Buffer.from(await file.arrayBuffer());
  if (!isSvg(raw) && !sniffImage(raw)) return { error: "SVG, PNG, JPG, WEBP, GIF 파일만 올릴 수 있습니다." };
  try {
    await saveAsset(menuIconKey(id), await normalizeMenuIcon(raw));
  } catch {
    return { error: "이미지를 읽을 수 없습니다." };
  }
  refresh();
  return { version: (await menuIconVersions()).get(id) ?? Date.now() };
}

/** 게시판의 메뉴 아이콘을 지운다 (그 메뉴는 글자로 보인다). */
export async function removeMenuIcon(id: number): Promise<{ error?: string }> {
  await requireUser();
  if (!Number.isInteger(id)) return { error: "잘못된 요청입니다." };
  await deleteAsset(menuIconKey(id));
  refresh();
  return {};
}
