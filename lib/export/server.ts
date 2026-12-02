import "server-only";
import { getLog, listAllPosts, listLogExcerpts } from "../data";
import { HttpError } from "../http";
import { getSiteSettings } from "../site-settings";
import { formatLogDate } from "../time";
import { renderLogsPdf, type PdfLog } from "./pdf-document";
import { EXPORT_MAX_LOGS, formatDice, type ExportOptions, type ExportPreview } from "./shared";

const PREVIEW_CHARS = 90;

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

/** 내보내기 창에 띄울 로그들과 앞부분 미리보기. ids 가 null 이면 전체 로그. */
export async function getExportPreviews(ids: number[] | null): Promise<ExportPreview[]> {
  const logs = await listLogExcerpts(ids);
  return logs.map((log) => ({
    id: log.id,
    title: log.title,
    logDate: log.logDate,
    postCount: log.postCount,
    bookmarkCount: log.bookmarkCount,
    lines: log.head.map((h) => ({
      speaker: h.kind === "character" ? h.name : null,
      text: clip([h.body, h.dice && `[${formatDice(h.dice)}]`].filter(Boolean).join(" ")),
    })),
  }));
}

/** 고른 로그들을 날짜순으로 한 PDF 에 담는다. 각 로그는 새 쪽에서 시작한다. */
export async function buildLogsPdf(ids: number[], options: ExportOptions) {
  if (ids.length === 0) throw new HttpError(400, "내보낼 로그를 고르세요.");
  if (ids.length > EXPORT_MAX_LOGS) throw new HttpError(400, `한 번에 ${EXPORT_MAX_LOGS}개까지 내보낼 수 있습니다.`);

  const logs: PdfLog[] = [];
  for (const id of ids) {
    const log = await getLog(id);
    if (!log) continue;
    const posts = await listAllPosts(id);
    logs.push({ ...log, posts: options.bookmarks ? posts : posts.map((p) => ({ ...p, bookmark: null })) });
  }
  if (logs.length === 0) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  logs.sort((a, b) => a.logDate.localeCompare(b.logDate) || a.id - b.id);

  const { title } = await getSiteSettings();
  return { pdf: await renderLogsPdf(logs, title), filename: fileName(logs) };
}

function fileName(logs: PdfLog[]) {
  const name =
    logs.length === 1
      ? `${formatLogDate(logs[0].logDate)} ${logs[0].title ?? "무제"}`
      : `로그 ${formatLogDate(logs[0].logDate)}-${formatLogDate(logs.at(-1)!.logDate)} (${logs.length}개)`;
  // 파일 이름에 쓸 수 없는 문자는 뺀다.
  return `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 120)}.pdf`;
}
