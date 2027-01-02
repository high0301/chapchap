// 브라우저에서 고른 마스토돈 내보내기 파일(.zip 또는 그 안의 outbox.json)을 읽는다. 파일은 서버로 보내지 않는다.
import { mergeToots, readOutbox, type Toot } from "./mastodon-export";

// 첨부 그림까지 든 압축 파일을 통째로 메모리에 올리므로 한도를 둔다
const ZIP_MAX = 1024 ** 3;
const JSON_MAX = 200 * 1024 ** 2;

export const isMastodonFile = (file: File) => /\.(zip|json)$/i.test(file.name);

export async function readMastodonFile(file: File): Promise<{ toots: Toot[] } | { error: string }> {
  const zip = /\.zip$/i.test(file.name);
  if (file.size > (zip ? ZIP_MAX : JSON_MAX))
    return { error: zip ? "압축 파일이 너무 큽니다. 압축을 풀고 안에 있는 outbox.json 을 골라 주세요." : "파일이 너무 큽니다." };
  try {
    if (!zip) return toResult(readOutbox(await file.text()));
    const { strFromU8, unzipSync } = await import("fflate");
    const base = (name: string) => name.split("/").pop();
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => (base(f.name) === "outbox.json" || base(f.name) === "actor.json") && f.originalSize <= JSON_MAX,
    });
    const find = (name: string) => {
      const key = Object.keys(files).find((k) => base(k) === name);
      return key && strFromU8(files[key]);
    };
    const outbox = find("outbox.json");
    if (!outbox) return { error: "압축 파일 안에 outbox.json 이 없습니다. 마스토돈에서 내려받은 아카이브인지 확인해 주세요." };
    return toResult(readOutbox(outbox, find("actor.json")));
  } catch {
    return { error: "파일을 읽지 못했습니다. 압축을 풀고 안에 있는 outbox.json 을 골라 주세요." };
  }
}

export function toResult(toots: Toot[] | null): { toots: Toot[] } | { error: string } {
  if (!toots) return { error: "마스토돈 내보내기 파일(outbox.json)이 아닙니다." };
  if (toots.length === 0) return { error: "가져올 툿이 없습니다. (부스트는 가져오지 않습니다)" };
  return { toots: mergeToots([], toots) };
}
