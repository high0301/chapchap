import "server-only";
import { addBgmFile, addBgmYoutube } from "./bgm";
import {
  BGM_DRAFT_FIELD,
  BGM_DRAFT_FILES,
  BGM_DRAFT_MAX_TOTAL,
  BGM_MAX_BYTES,
  BGM_MAX_TRACKS,
  cleanBgmTitle,
  parseYoutubeId,
  sniffAudio,
} from "./bgm-shared";

// 새 로그를 만들 때 폼에 같이 붙여 보낸 BGM (lib/bgm-shared.ts appendBgmDraft).
// 로그를 만들기 전에 모두 검사하고, 로그를 만든 뒤 그 로그의 BGM 으로 순서대로 넣는다.

export type ReadyBgm =
  | { kind: "file"; title: string; audio: Buffer; mime: string }
  | { kind: "youtube"; title: string; youtubeId: string };

const fail = (error: string) => ({ error: `BGM: ${error}` });

export async function readBgmDraft(form: FormData): Promise<{ tracks: ReadyBgm[] } | { error: string }> {
  const raw = form.get(BGM_DRAFT_FIELD);
  if (typeof raw !== "string" || raw === "") return { tracks: [] };
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return fail("잘못된 요청입니다.");
  }
  if (!Array.isArray(list)) return fail("잘못된 요청입니다.");
  if (list.length > BGM_MAX_TRACKS) return fail(`${BGM_MAX_TRACKS}곡까지 넣을 수 있습니다.`);

  const files = form.getAll(BGM_DRAFT_FILES).filter((f): f is File => f instanceof File);
  if (files.reduce((n, f) => n + f.size, 0) > BGM_DRAFT_MAX_TOTAL) return fail("파일이 너무 큽니다.");

  const tracks: ReadyBgm[] = [];
  let next = 0;
  for (const item of list as { kind?: unknown; title?: unknown; youtubeId?: unknown }[]) {
    if (!item || typeof item !== "object") return fail("잘못된 요청입니다.");
    const title = cleanBgmTitle(item.title);
    if (item.kind === "youtube") {
      const youtubeId = parseYoutubeId(typeof item.youtubeId === "string" ? item.youtubeId : "");
      if (!youtubeId) return fail("유튜브 영상 주소를 확인하세요.");
      tracks.push({ kind: "youtube", title, youtubeId });
    } else if (item.kind === "file") {
      const file = files[next++];
      if (!file || file.size === 0) return fail("오디오 파일을 다시 골라 주세요.");
      if (file.size > BGM_MAX_BYTES) return fail(`오디오는 한 곡에 ${BGM_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.`);
      const audio = Buffer.from(await file.arrayBuffer());
      const mime = sniffAudio(audio);
      if (!mime) return fail(`${file.name}: MP3, M4A, AAC, OGG, WAV, FLAC, WEBM 오디오만 올릴 수 있습니다.`);
      tracks.push({
        kind: "file",
        title: title || cleanBgmTitle(file.name.replace(/\.[^.]+$/, "")) || "제목 없음",
        audio,
        mime,
      });
    } else {
      return fail("잘못된 요청입니다.");
    }
  }
  return { tracks };
}

/** 검사를 마친 BGM 을 로그의 재생 목록에 순서대로 넣는다 */
export async function saveBgmDraft(logId: number, userId: number, tracks: ReadyBgm[]) {
  const scope = { kind: "log", id: logId } as const;
  for (const t of tracks) {
    if (t.kind === "file") await addBgmFile(scope, { title: t.title, audio: t.audio, mime: t.mime, userId });
    else await addBgmYoutube(scope, { title: t.title, youtubeId: t.youtubeId, userId });
  }
}
