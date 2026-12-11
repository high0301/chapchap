import "server-only";
import { zipSync } from "fflate";
import { listBoardComments, listBoardMemos, listBoardPostsWithRaw } from "../board";
import { plainText } from "../chat-links";
import { parseChat, resolveSpeakers, speakersOf } from "../chat-parse";
import { getLog, listAllPosts, listLogExcerpts, type LogDetail } from "../data";
import { HttpError } from "../http";
import { listHandoutsForExport, type ExportHandout } from "../handouts";
import { listLogPages } from "../log-pages";
import { maskSecret } from "../secret";
import { getSiteSettings } from "../site-settings";
import { dayKey, formatLogDate } from "../time";
import { MAIN_PAGE_NAME, SHARED_PAGE_NAME, type Post } from "../types";
import { renderBoardsPdf, renderLogsPdf, type PdfBoardPost, type PdfLog } from "./pdf-document";
import { EXPORT_MAX, formatDice, type ExportKind, type ExportOptions, type ExportPreview } from "./shared";

const PREVIEW_CHARS = 90;
const PREVIEW_LINES = 3;

/** "?ids=1,2,3" -> [1, 2, 3]. 값이 없으면 null(=전체). 형식이 틀리면 400. */
export function parseExportIds(raw: string | null, { max }: { max?: number } = {}) {
  if (raw === null) return null;
  if (!/^\d{1,9}(,\d{1,9})*$/.test(raw)) throw new HttpError(400, "잘못된 요청입니다.");
  const ids = [...new Set(raw.split(",").map(Number))];
  if (max && ids.length > max) throw new HttpError(400, `한 번에 ${max}개까지 내보낼 수 있습니다.`);
  return ids;
}

function clip(text: string) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_CHARS ? `${flat.slice(0, PREVIEW_CHARS)}…` : flat;
}

/** 내보내기 창에 띄울 글들과 앞부분 미리보기. ids 가 null 이면 전체. */
export function getExportPreviews(kind: ExportKind, ids: number[] | null): Promise<ExportPreview[]> {
  return kind === "board" ? getBoardPreviews(ids) : getLogPreviews(ids);
}

/** 내려줄 파일. PDF 한 파일, 또는 여러 문서면 문서마다 PDF 를 담은 ZIP */
export type ExportFile = { body: Uint8Array<ArrayBuffer>; filename: string; type: "application/pdf" | "application/zip" };

/**
 * 로그: 고른 로그들을 한 PDF 에 담는다 (로그마다 새 쪽). 탭(채팅 페이지)으로 나뉜 로그가 있으면 탭마다 PDF 를 따로 만들어 ZIP 으로.
 * 아카이브: 글마다 PDF 하나씩, 둘 이상이면 ZIP 으로.
 */
export function buildExportPdf(kind: ExportKind, ids: number[], options: ExportOptions) {
  if (ids.length === 0) throw new HttpError(400, `내보낼 ${kind === "board" ? "글" : "로그"}을 고르세요.`);
  if (ids.length > EXPORT_MAX) throw new HttpError(400, `한 번에 ${EXPORT_MAX}개까지 내보낼 수 있습니다.`);
  return kind === "board" ? buildBoardsPdf(ids, options) : buildLogsPdf(ids, options);
}

// ---------- LOG ----------

async function getLogPreviews(ids: number[] | null): Promise<ExportPreview[]> {
  const logs = await listLogExcerpts(ids);
  return logs.map((log) => ({
    id: log.id,
    title: log.title,
    date: formatLogDate(log.logDate),
    meta: [
      log.pageCount > 0 && `탭 ${log.pageCount + 1}개`,
      log.handoutCount > 0 && `핸드아웃 ${log.handoutCount}`,
      log.bookmarkCount > 0 && `책갈피 ${log.bookmarkCount}`,
      `${log.postCount} posts`,
    ]
      .filter(Boolean)
      .join(" · "),
    lines: log.head.map((h) => ({
      speaker: h.kind === "character" ? h.name : null,
      text: clip([h.body, h.dice && `[${formatDice(h.dice)}]`].filter(Boolean).join(" ")),
    })),
  }));
}

/**
 * 로그 하나를 탭(채팅 페이지)마다 문서로 나눈다. 탭이 없으면 문서 하나.
 * 글이 없는 탭은 빼되, 모두 비었으면 기본 페이지 하나는 남긴다.
 * 핸드아웃은 탭이 없으면 그 문서 끝에, 탭이 있으면 어느 탭에도 속하지 않으니 따로 문서 하나로.
 */
async function logDocuments(log: LogDetail, posts: Post[], handouts: ExportHandout[]): Promise<PdfLog[]> {
  const pages = await listLogPages(log.id);
  if (pages.length === 0) return [{ ...log, posts, handouts }];
  const tabs = [
    { id: null, name: log.mode === "personal" ? SHARED_PAGE_NAME : MAIN_PAGE_NAME, ownerId: null },
    ...pages,
  ];
  const docs: PdfLog[] = tabs.map((tab) => ({
    ...log,
    pageName: tab.name,
    // 개인 대화창에는 그 주인의 캐릭터만 등장한다
    characters: tab.ownerId === null ? log.characters : log.characters.filter((c) => c.ownerId === tab.ownerId),
    posts: posts.filter((p) => p.pageId === tab.id),
  }));
  const filled = docs.filter((d) => d.posts.length > 0);
  const result = filled.length > 0 ? filled : docs.slice(0, 1);
  if (handouts.length > 0) result.push({ ...log, posts: [], pageName: "핸드아웃", handouts, handoutsOnly: true });
  return result;
}

/** 로그는 날짜순. 탭으로 나뉜 로그가 있으면 문서(로그·탭)마다 PDF 를 담은 ZIP */
async function buildLogsPdf(ids: number[], options: ExportOptions): Promise<ExportFile> {
  const logs: PdfLog[][] = [];
  for (const id of ids) {
    const log = await getLog(id);
    if (!log) continue;
    const posts = await listAllPosts(id);
    const handouts = options.handouts ? await listHandoutsForExport(id) : [];
    logs.push(await logDocuments(log, options.bookmarks ? posts : posts.map((p) => ({ ...p, bookmark: null })), handouts));
  }
  if (logs.length === 0) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  logs.sort(([a], [b]) => a.logDate.localeCompare(b.logDate) || a.id - b.id);
  const first = logs[0][0];
  const last = logs.at(-1)![0];
  const logName = (log: PdfLog) => `${formatLogDate(log.logDate)} ${log.title ?? "무제"}`;
  const range = `로그 ${formatLogDate(first.logDate)}-${formatLogDate(last.logDate)} (${logs.length}개)`;

  const { title: siteTitle } = await getSiteSettings();
  // 탭으로 나뉜 로그가 없으면 지금까지처럼 한 PDF 에 담는다.
  const docs = logs.flat();
  if (docs.length === logs.length) {
    const name = logs.length === 1 ? logName(first) : range;
    return { body: new Uint8Array(await renderLogsPdf(docs, siteTitle)), filename: fileName(name), type: "application/pdf" };
  }

  // 앞에 순번을 달아 ZIP 안에서 날짜·탭 순서대로 늘어서게 한다. (이름이 같아도 겹치지 않는다)
  const files: Record<string, Uint8Array> = {};
  const width = String(docs.length).length;
  for (const [i, doc] of docs.entries()) {
    const name = fileName(doc.pageName ? `${logName(doc)} - ${doc.pageName}` : logName(doc));
    files[`${String(i + 1).padStart(width, "0")} ${name}`] = new Uint8Array(await renderLogsPdf([doc], siteTitle));
  }
  return {
    // PDF 는 이미 압축되어 있어 다시 압축하지 않는다 (level 0)
    body: zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>,
    filename: fileName(logs.length === 1 ? logName(first) : range, "zip"),
    type: "application/zip",
  };
}

// ---------- 아카이브 ----------

/** 읽을 수 없는 비밀글은 뺀다 (목록·PDF 모두) */
async function readableBoardPosts(ids: number[] | null) {
  const posts = await maskSecret("board", await listBoardPostsWithRaw(ids), () => ({}));
  return posts.filter((p) => !p.locked);
}

async function getBoardPreviews(ids: number[] | null): Promise<ExportPreview[]> {
  const posts = await readableBoardPosts(ids);
  return posts.map((post) => {
    const items = parseChat(post.raw, post.format);
    const labels = new Map(resolveSpeakers(speakersOf(items), post.speakers).map((s) => [s.name, s.label]));
    const counts = [post.memoCount > 0 && `메모 ${post.memoCount}`, post.commentCount > 0 && `댓글 ${post.commentCount}`].filter(Boolean);
    return {
      id: post.id,
      title: post.title,
      date: dayKey(post.createdAt),
      meta: [...counts, post.authorName ?? "알 수 없음"].join(" · "),
      lines: items
        .flatMap((it) => (it.type === "msg" ? [it] : []))
        .slice(0, PREVIEW_LINES)
        .map((it) => ({ speaker: it.speaker ? (labels.get(it.speaker) ?? it.speaker) : null, text: clip(plainText(it.body)) })),
    };
  });
}

/** 아카이브 글은 글마다 따로 PDF 를 만든다. 둘 이상이면 올린 순서대로 ZIP 에 담는다. */
async function buildBoardsPdf(ids: number[], options: ExportOptions): Promise<ExportFile> {
  const rows = await readableBoardPosts(ids);
  if (rows.length === 0) throw new HttpError(404, "글을 찾을 수 없습니다.");
  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);

  const posts: PdfBoardPost[] = [];
  for (const post of rows) {
    const items = parseChat(post.raw, post.format);
    const [memos, comments] = await Promise.all([
      options.memos && post.memoCount > 0 ? listBoardMemos(post.id) : [],
      options.comments && post.commentCount > 0 ? listBoardComments(post.id) : [],
    ]);
    posts.push({ ...post, items, speakers: resolveSpeakers(speakersOf(items), post.speakers), memos, comments });
  }

  const { title: siteTitle } = await getSiteSettings();
  const nameOf = (post: PdfBoardPost) => fileName(`${dayKey(post.createdAt)} ${post.title}`);
  if (posts.length === 1) {
    return { body: new Uint8Array(await renderBoardsPdf(posts, siteTitle)), filename: nameOf(posts[0]), type: "application/pdf" };
  }

  // 앞에 순번을 달아 ZIP 안에서 올린 순서대로 늘어서게 한다. (제목이 같아도 이름이 겹치지 않는다)
  const files: Record<string, Uint8Array> = {};
  const width = String(posts.length).length;
  for (const [i, post] of posts.entries()) {
    files[`${String(i + 1).padStart(width, "0")} ${nameOf(post)}`] = new Uint8Array(await renderBoardsPdf([post], siteTitle));
  }
  const range = `${dayKey(posts[0].createdAt)}-${dayKey(posts.at(-1)!.createdAt)}`;
  return {
    // PDF 는 이미 압축되어 있어 다시 압축하지 않는다 (level 0)
    // fflate 는 늘 새 ArrayBuffer 에 담아 돌려준다 (SharedArrayBuffer 가 아니다)
    body: zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>,
    filename: fileName(`아카이브 ${range} (${posts.length}개)`, "zip"),
    type: "application/zip",
  };
}

function fileName(name: string, ext: "pdf" | "zip" = "pdf") {
  // 파일 이름에 쓸 수 없는 문자는 뺀다.
  return `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 120) || "export"}.${ext}`;
}
