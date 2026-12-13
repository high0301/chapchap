import { connection } from "next/server";
import { getViewer } from "@/lib/auth";
import { getBgmAudioInfo, readBgmAudio } from "@/lib/bgm";

/** 한 번에 보내는 최대 크기. 브라우저는 열린 구간 요청(bytes=0-)으로 받다가 필요한 만큼 이어서 요청한다. */
const CHUNK = 2 * 1024 * 1024;

// Settings → BGM 에서 올린 오디오. 사이트를 볼 수 있는 사람(회원·방문자)에게만 보낸다.
// 재생 위치 이동(탐색)이 되도록 Range 요청에 206 으로 답한다.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  if (!(await getViewer())) return new Response(null, { status: 403 });
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return new Response(null, { status: 404 });
  const info = await getBgmAudioInfo(id);
  if (!info) return new Response(null, { status: 404 });

  const versioned = new URL(req.url).searchParams.get("v") === String(info.version);
  const headers: Record<string, string> = {
    "Content-Type": info.mime,
    "Accept-Ranges": "bytes",
    // 로그인한 사람만 받으므로 공용 캐시에는 두지 않는다
    "Cache-Control": versioned ? "private, max-age=31536000, immutable" : "private, no-cache",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };

  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range) {
    const data = await readBgmAudio(id, 0, info.size);
    if (!data) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Length": String(info.size) } });
  }

  let start: number;
  let end: number;
  if (range[1] === "") {
    // bytes=-N : 끝에서 N 바이트
    const n = Number(range[2]);
    start = Math.max(0, info.size - n);
    end = info.size - 1;
  } else {
    start = Number(range[1]);
    end = range[2] === "" ? Math.min(info.size - 1, start + CHUNK - 1) : Math.min(Number(range[2]), info.size - 1);
  }
  if (!(start <= end) || start >= info.size) {
    return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${info.size}` } });
  }
  const data = await readBgmAudio(id, start, end - start + 1);
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), {
    status: 206,
    headers: { ...headers, "Content-Length": String(data.length), "Content-Range": `bytes ${start}-${end}/${info.size}` },
  });
}
