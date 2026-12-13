/** BGM 재생 목록 (서버·브라우저 공용) */

export type BgmTrack = {
  id: number;
  kind: "file" | "youtube";
  title: string;
  /** youtube 일 때 영상 ID (11글자) */
  youtubeId: string | null;
  /** 파일을 바꿀 때마다 달라지는 값. 오디오 주소 뒤에 ?v= 로 붙여 오래 캐시한다. */
  version: number;
};

/** BGM 이 붙는 곳: 사이트 전체 / 로그 / 캐릭터 */
export type BgmScope = { kind: "site" } | { kind: "log"; id: number } | { kind: "character"; id: number };

export function parseBgmScope(v: unknown): BgmScope | null {
  if (!v || typeof v !== "object") return null;
  const s = v as { kind?: unknown; id?: unknown };
  if (s.kind === "site") return { kind: "site" };
  if ((s.kind === "log" || s.kind === "character") && Number.isSafeInteger(s.id) && (s.id as number) > 0) {
    return { kind: s.kind, id: s.id as number };
  }
  return null;
}

export const BGM_MAX_BYTES = 30 * 1024 * 1024;
export const BGM_TITLE_MAX = 100;
export const BGM_MAX_TRACKS = 100;
export const BGM_ACCEPT = "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/x-wav,audio/flac,audio/webm,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm";

export const bgmAudioUrl = (t: Pick<BgmTrack, "id" | "version">) => `/bgm/${t.id}?v=${t.version}`;

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * 유튜브 주소에서 영상 ID 를 꺼낸다. 영상 ID 만 넣어도 된다.
 * youtube.com/watch?v=, youtu.be/, /shorts/, /embed/, /live/, music.youtube.com 을 받는다.
 */
export function parseYoutubeId(input: string): string | null {
  const s = input.trim();
  if (YOUTUBE_ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = url.searchParams.get("v");
    const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
    if (!id && m) id = m[1];
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

export type BgmAudioType = "audio/mpeg" | "audio/mp4" | "audio/ogg" | "audio/wav" | "audio/flac" | "audio/webm" | "audio/aac";

/** 파일 시그니처로 오디오 형식을 판별한다 (확장자·Content-Type 은 믿지 않는다). */
export function sniffAudio(buf: Uint8Array): BgmAudioType | null {
  if (buf.length < 12) return null;
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.subarray(a, b));
  if (ascii(0, 3) === "ID3") return "audio/mpeg";
  if (ascii(4, 8) === "ftyp") return "audio/mp4";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "audio/wav";
  if (ascii(0, 4) === "fLaC") return "audio/flac";
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "audio/webm";
  // ADTS AAC: FFF1 / FFF9
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return "audio/aac";
  // ID3 없는 MP3: 프레임 동기 비트 (11비트 1) + layer III
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x06) === 0x02) return "audio/mpeg";
  return null;
}
