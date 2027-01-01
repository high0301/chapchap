// 올린 HTML 문서를 화면에 그릴 모양으로 다듬는다. 저장된 원본은 그대로 두고, 볼 때만 바꾼다.
// 스크립트를 돌리지 않으므로, 티스토리 서버나 스크립트가 해 주던 일(치환자, 유튜브)을 여기서 대신한다.
// 더보기·접기를 누르는 동작은 app/(main)/documents/[id]/html-toggle.ts 에 있다.

/**
 * HTML 문서 보기(/api/documents/[id]?view)에만 쓰는 CSP.
 * 그림·CSS·글꼴은 바깥 것도 받고, 스크립트·폼·안쪽 프레임은 막는다.
 * allow-same-origin 은 바깥 화면이 높이를 재고 누르기를 받기 위해서다. allow-scripts 가 없으니 안의 내용이 앱을 건드릴 수는 없다.
 */
export const HTML_VIEW_CSP = [
  "default-src 'none'",
  "img-src 'self' data: blob: http: https:",
  "media-src 'self' data: blob: http: https:",
  "style-src 'self' 'unsafe-inline' http: https:",
  "font-src 'self' data: http: https:",
  "form-action 'none'",
  "frame-ancestors 'self'",
  "sandbox allow-same-origin",
].join("; ");

// 문서 안의 CSS 가 이기도록 맨 앞에 넣는다.
// 안쪽 스크롤바는 숨긴다: 높이를 재는 순간 생긴 스크롤바가 폭을 줄여서, 그림 높이가 달라지며 계속 남는다.
const BASE_STYLE = `<style>
html{scrollbar-width:none}
.btn-toggle-moreless{cursor:pointer}
[data-ke-type="moreLess"] .moreless-content{display:none}
.imageblock img,.hte-image img{max-width:100%;height:auto}
.hte-image{margin:1em 0;text-align:center}
.hte-image figcaption{font-size:.85em;opacity:.7}
.hte-video{position:relative;display:block;width:480px;max-width:100%;margin:1em auto}
.hte-video img{display:block;width:100%}
.hte-video span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:.5em 1em;background:rgba(0,0,0,.75);color:#fff;font-size:14px;white-space:nowrap}
</style>`;

export function renderHtmlDocument(html: string) {
  const body = html
    .replace(/\[##_([A-Za-z0-9]+)\|([\s\S]*?)_##\]/g, (all, type: string, rest: string) => tistoryTag(type, rest) ?? all)
    // 옛 티스토리 접은글: [#M_더보기|접기|내용_M#]
    .replace(/\[#M_([^|\]]*)\|([^|\]]*)\|([\s\S]*?)_M#\]/g, (_, more: string, less: string, content: string) => {
      const [m, l] = [more.trim() || "더보기", less.trim() || "접기"].map((t) => escapeHtml(decodeEntities(t)));
      return `<div data-ke-type="moreLess" data-text-more="${m}" data-text-less="${l}"><a class="btn-toggle-moreless">${m}</a><div class="moreless-content">${content}</div></div>`;
    })
    .replace(/<iframe\b([^>]*)>(?:[^<]*<\/iframe\s*>)?/gi, (_, attrs: string) => embedLink(attrs));
  // doctype 이 없는 조각도 표준 모드로 그린다. 원본에 또 있으면 브라우저가 뒤의 것을 무시한다.
  return `<!DOCTYPE html>${BASE_STYLE}${body}`;
}

/** 티스토리 치환자 [##_종류|…_##]. 그림·첨부가 아니면 null (원래 글자를 남긴다) */
function tistoryTag(type: string, rest: string): string | null {
  const text = decodeEntities(rest);
  const isImage = /^(Image|ImageGrid|ImageSlide|Gallery|[123][CLR])$/i.test(type);
  if (!isImage) return /^(File|Video|Audio)$/i.test(type) ? `<em>(티스토리 첨부 파일은 볼 수 없습니다)</em>` : null;

  // 새 편집기: kage@a/b/c/img.png, 옛 편집기: cfile1.uf@ABC123.jpg
  const urls = [...text.matchAll(/kage@([\w./-]+)|(cfile\d+\.uf)@(\w+)/g)].map((m) =>
    m[1] ? `https://blog.kakaocdn.net/dn/${m[1]}` : `https://${m[2]}.tistory.com/image/${m[3]}`,
  );
  if (urls.length === 0) return null;
  // 한 장짜리 새 형식만 뒤에 JSON 으로 폭·설명이 붙는다
  const info = urls.length === 1 ? parseJson(text.slice(text.indexOf("{"))) : {};
  const width = Number(info.width);
  const size = Number.isFinite(width) && width > 0 ? ` width="${Math.round(width)}"` : "";
  const alt = escapeHtml(typeof info.alt === "string" ? info.alt : "");
  const caption = typeof info.caption === "string" ? info.caption.replace(/<[^>]*>/g, "").trim() : "";
  const images = urls.map((url) => `<img src="${escapeHtml(url)}" alt="${alt}"${size}>`).join("\n");
  // figure 는 <p> 안에 못 들어가지만, 그때는 브라우저가 <p> 를 닫고 이어 그린다
  return `<figure class="hte-image">${images}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}</figure>`;
}

/** 안쪽 프레임은 스크립트 없이는 재생되지 않으므로, 새 탭에서 여는 링크로 바꾼다. 유튜브는 썸네일을 보여 준다. */
function embedLink(attrs: string) {
  const raw = /(?:^|\s)(?:data-)?src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs);
  let url: URL;
  try {
    url = new URL(decodeEntities(raw?.[1] ?? raw?.[2] ?? raw?.[3] ?? ""), "https://invalid.invalid");
  } catch {
    return "";
  }
  if (!/^https?:$/.test(url.protocol) || url.hostname === "invalid.invalid") return "";
  const id = /(^|\.)youtube(-nocookie)?\.com$/.test(url.hostname) ? /^\/embed\/([\w-]{11})$/.exec(url.pathname)?.[1] : undefined;
  if (!id) return `<p><a href="${escapeHtml(url.href)}">${escapeHtml(url.hostname)} 에서 보기</a></p>`;
  const start = /^\d+$/.exec(url.searchParams.get("start") ?? "")?.[0];
  const watch = `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`;
  return `<a class="hte-video" href="${escapeHtml(watch)}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt=""><span>유튜브에서 보기</span></a>`;
}

function parseJson(text: string): Record<string, unknown> {
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

const ENTITIES: Record<string, string> = { quot: '"', "#34": '"', "#39": "'", apos: "'", lt: "<", gt: ">", amp: "&" };
const decodeEntities = (s: string) => s.replace(/&(quot|#34|#39|apos|lt|gt|amp);/g, (_, e: string) => ENTITIES[e]);
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
