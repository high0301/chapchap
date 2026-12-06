import "server-only";
import type { TransactionSql } from "postgres";
import { canView, type Viewer } from "./auth";
import { listLogRefs } from "./data";
import { sql } from "./db";
import { getSecretAccess, SECRET_TITLE } from "./secret";
import type { GalleryLogRef, LogLinkedItem } from "./types";

// 문서·아카이브 글 ↔ 로그 잇기. 갤러리 이미지처럼 글 쪽에서 로그를 고르고, 로그 화면에서 모아 본다.
// (db/migrations/039_log_links.sql)

/** 글 하나에 이을 수 있는 로그 수 */
export const LOG_LINKS_MAX = 50;

export type LogLinkKind = "document" | "board";

/** 폼에서 받은 로그 id 들. 숫자가 아닌 값과 중복은 뺀다. */
export function readLogIds(values: unknown[]) {
  return [...new Set(values.map(String).filter((v) => /^\d{1,9}$/.test(v)).map(Number))].slice(0, LOG_LINKS_MAX);
}

/** 문서·아카이브 글에 이은 로그를 통째로 바꾼다. 없는 로그 id 는 저절로 빠진다. */
export async function setLinkedLogs(tx: TransactionSql, kind: LogLinkKind, itemId: number, logIds: number[]) {
  if (kind === "document") {
    await tx`delete from document_logs where document_id = ${itemId} and log_id <> all(${logIds}::int[])`;
    if (logIds.length) {
      await tx`
        insert into document_logs (document_id, log_id)
        select ${itemId}, id from logs where id = any(${logIds}::int[])
        on conflict do nothing`;
    }
  } else {
    await tx`delete from board_post_logs where post_id = ${itemId} and log_id <> all(${logIds}::int[])`;
    if (logIds.length) {
      await tx`
        insert into board_post_logs (post_id, log_id)
        select ${itemId}, id from logs where id = any(${logIds}::int[])
        on conflict do nothing`;
    }
  }
}

/** 문서·아카이브 글에 이은 로그 (최근 로그부터) */
export async function listLinkedLogs(kind: LogLinkKind, itemId: number): Promise<GalleryLogRef[]> {
  const link =
    kind === "document"
      ? sql`select log_id from document_logs where document_id = ${itemId}`
      : sql`select log_id from board_post_logs where post_id = ${itemId}`;
  return sql<GalleryLogRef[]>`
    select id, title, to_char(log_date, 'YYYY-MM-DD') as "logDate", secret
    from logs where id in (${link})
    order by log_date desc, id desc`;
}

/**
 * 글 화면에 보일 이은 로그. 방문자가 로그 메뉴를 볼 수 없으면 비우고,
 * 읽을 수 없는 비밀 로그는 제목을 가린다.
 */
export async function linkedLogsFor(viewer: Viewer, kind: LogLinkKind, itemId: number): Promise<GalleryLogRef[]> {
  if (!canView(viewer, "log")) return [];
  const [logs, { canRead }] = await Promise.all([listLinkedLogs(kind, itemId), getSecretAccess()]);
  return logs.map((l) => (canRead("log", l.id, !!l.secret) ? l : { ...l, title: SECRET_TITLE }));
}

/**
 * 로그 화면에 보일, 이 로그에 이어진 문서·아카이브 글 (최근에 올린 것부터).
 * 방문자가 볼 수 없는 메뉴의 것은 빼고, 읽을 수 없는 비밀글은 제목을 가린다.
 */
export async function linkedItemsForLog(viewer: Viewer, logId: number): Promise<LogLinkedItem[]> {
  const [documents, posts, { canRead }] = await Promise.all([
    canView(viewer, "documents")
      ? sql<{ id: number; title: string; secret: boolean; createdAt: string }[]>`
          select d.id, d.title, d.secret, to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt"
          from document_logs dl join documents d on d.id = dl.document_id
          where dl.log_id = ${logId}`
      : [],
    canView(viewer, "board")
      ? sql<{ id: number; title: string; secret: boolean; createdAt: string }[]>`
          select p.id, p.title, p.secret, to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt"
          from board_post_logs bl join board_posts p on p.id = bl.post_id
          where bl.log_id = ${logId}`
      : [],
    getSecretAccess(),
  ]);
  const items: LogLinkedItem[] = [
    ...documents.map((d) => ({ kind: "document" as const, ...d })),
    ...posts.map((p) => ({ kind: "board" as const, ...p })),
  ];
  return items
    .map((it) => (canRead(it.kind, it.id, it.secret) ? it : { ...it, title: SECRET_TITLE }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}

/** 로그 고르는 칸(LogPicker)에 띄울 로그 전부. 읽을 수 없는 비밀 로그는 제목을 가린다. */
export async function logPickerOptions(): Promise<GalleryLogRef[]> {
  const [logs, { canRead }] = await Promise.all([listLogRefs(), getSecretAccess()]);
  return logs.map((l) => (canRead("log", l.id, !!l.secret) ? l : { ...l, title: SECRET_TITLE }));
}
