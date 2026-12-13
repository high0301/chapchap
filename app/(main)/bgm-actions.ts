"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  addBgmFile,
  addBgmYoutube,
  canEditBgm,
  countBgm,
  deleteBgmTrack,
  renameBgmTrack,
  reorderBgmTracks,
} from "@/lib/bgm";
import {
  BGM_MAX_BYTES,
  BGM_MAX_TRACKS,
  BGM_TITLE_MAX,
  parseBgmScope,
  parseYoutubeId,
  sniffAudio,
  type BgmScope,
} from "@/lib/bgm-shared";

// BGM 재생 목록 고치기. 사이트 전체(Settings)는 회원 누구나, 로그는 만든 사람, 캐릭터는 주인만 고친다.

type Result = { error?: string };

const cleanTitle = (s: unknown) =>
  (typeof s === "string" ? s : "").replace(/\s+/g, " ").trim().slice(0, BGM_TITLE_MAX);

/** 로그인·권한 확인. 통과하면 고칠 곳과 사용자를, 아니면 오류를 돌려준다. */
async function authorize(rawScope: unknown) {
  const user = await requireUser();
  const scope = parseBgmScope(rawScope);
  if (!scope) return { error: "잘못된 요청입니다." } as const;
  if (!(await canEditBgm(scope, user.id))) return { error: "이 BGM 을 고칠 권한이 없습니다." } as const;
  return { scope, user } as const;
}

async function full(scope: BgmScope) {
  return (await countBgm(scope)) >= BGM_MAX_TRACKS ? { error: `BGM 은 ${BGM_MAX_TRACKS}곡까지 넣을 수 있습니다.` } : null;
}

/** 오디오 파일을 올려 재생 목록 끝에 넣는다. 제목을 비우면 파일 이름(확장자 뺀)을 쓴다. */
export async function uploadBgm(rawScope: BgmScope, form: FormData): Promise<Result> {
  const auth = await authorize(rawScope);
  if ("error" in auth) return auth;
  const file = form.get("audio");
  if (!(file instanceof File) || file.size === 0) return { error: "오디오 파일을 고르세요." };
  if (file.size > BGM_MAX_BYTES) return { error: `오디오는 ${BGM_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.` };
  const limit = await full(auth.scope);
  if (limit) return limit;
  const audio = Buffer.from(await file.arrayBuffer());
  const mime = sniffAudio(audio);
  if (!mime) return { error: "MP3, M4A, AAC, OGG, WAV, FLAC, WEBM 오디오만 올릴 수 있습니다." };
  const title = cleanTitle(form.get("title")) || cleanTitle(file.name.replace(/\.[^.]+$/, "")) || "제목 없음";
  await addBgmFile(auth.scope, { title, audio, mime, userId: auth.user.id });
  refresh();
  return {};
}

/** 유튜브 링크를 재생 목록 끝에 넣는다. 영상은 저장하지 않고 ID 만 둔다. */
export async function addYoutubeBgm(rawScope: BgmScope, input: { url: string; title: string }): Promise<Result> {
  const auth = await authorize(rawScope);
  if ("error" in auth) return auth;
  const youtubeId = parseYoutubeId(input.url ?? "");
  if (!youtubeId) return { error: "유튜브 영상 주소를 확인하세요." };
  const limit = await full(auth.scope);
  if (limit) return limit;
  await addBgmYoutube(auth.scope, { title: cleanTitle(input.title), youtubeId, userId: auth.user.id });
  refresh();
  return {};
}

export async function renameBgm(rawScope: BgmScope, id: number, title: string): Promise<Result> {
  const auth = await authorize(rawScope);
  if ("error" in auth) return auth;
  if (!Number.isSafeInteger(id)) return { error: "잘못된 요청입니다." };
  await renameBgmTrack(auth.scope, id, cleanTitle(title));
  refresh();
  return {};
}

export async function removeBgm(rawScope: BgmScope, id: number): Promise<Result> {
  const auth = await authorize(rawScope);
  if ("error" in auth) return auth;
  if (!Number.isSafeInteger(id)) return { error: "잘못된 요청입니다." };
  await deleteBgmTrack(auth.scope, id);
  refresh();
  return {};
}

export async function reorderBgm(rawScope: BgmScope, ids: number[]): Promise<Result> {
  const auth = await authorize(rawScope);
  if ("error" in auth) return auth;
  if (!Array.isArray(ids) || ids.length > BGM_MAX_TRACKS || !ids.every(Number.isSafeInteger)) {
    return { error: "잘못된 요청입니다." };
  }
  await reorderBgmTracks(auth.scope, ids);
  refresh();
  return {};
}
