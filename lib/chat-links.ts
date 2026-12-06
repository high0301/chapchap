// 대화 글 속 링크: 원문에 적은 그대로 두고, 그릴 때 나눈다. 서버(PDF)와 클라이언트(화면·미리보기)가 같이 쓰는 순수 함수.
//  - https://… 주소는 저절로 링크가 된다.
//  - [보일 글자](https://주소) 로 적으면 글자에 링크가 걸린다.
// http(s) 주소만 링크로 만든다 (javascript: 같은 것은 글자 그대로 남는다).

export type TextPart = { text: string; url?: string };

// [글자](주소) 또는 맨 주소. 주소에는 공백과 괄호 닫기 전까지. 글자에는 ] 와 줄바꿈이 없어야 한다.
const LINK_RE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>"]+/g;
// 맨 주소 끝에 붙은 문장 부호는 주소에서 뺀다 ("…보세요 https://a.com." 의 마침표)
const TRAILING = /[.,!?;:'"…~)\]}>」』】〉》]+$/;

/** 주소를 표준 모양으로 (한글 경로는 %인코딩, 한글 도메인은 punycode). PDF 뷰어도 열 수 있게. 못 읽으면 null */
function normalize(url: string) {
  try {
    return new URL(url).href;
  } catch {
    return null;
  }
}

/** 글을 글자 조각과 링크 조각으로 나눈다. 링크가 없으면 조각 하나. 글자는 적은 그대로, url 은 표준 모양. */
export function splitLinks(text: string): TextPart[] {
  if (!text.includes("http")) return [{ text }];
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    const start = m.index;
    let end = start + m[0].length;
    let part: TextPart;
    if (m[1] !== undefined) {
      const url = normalize(m[2]);
      if (!url) continue;
      part = { text: m[1], url };
    } else {
      let url = m[0];
      // 괄호 안에 쓴 주소 "(https://a.com)" 처럼 여는 괄호가 없는 닫는 괄호도 뺀다
      const tail = TRAILING.exec(url);
      if (tail) {
        let cut = tail[0];
        const opens = (url.match(/\(/g) ?? []).length;
        const closes = (url.slice(0, url.length - cut.length).match(/\)/g) ?? []).length;
        // 주소 안에 짝이 맞는 괄호가 있으면 (위키 주소 등) 닫는 괄호 하나는 남긴다
        if (opens > closes && cut.startsWith(")")) cut = cut.slice(1);
        url = url.slice(0, url.length - cut.length);
        end -= cut.length;
      }
      const href = /^https?:\/\/[^/]/.test(url) ? normalize(url) : null;
      if (!href) continue;
      part = { text: url, url: href };
    }
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push(part);
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length ? parts : [{ text }];
}

/** 링크 표시를 걷어 낸 글 ([글자](주소) → 글자). 미리보기·발췌 글처럼 링크를 못 거는 곳에 쓴다. */
export function plainText(text: string) {
  return splitLinks(text)
    .map((p) => p.text)
    .join("");
}

/** "이름: 내용" 형식에서 이 줄이 주소로 시작하는지 (그러면 "https" 를 이름으로 읽지 않는다) */
export function startsWithLink(line: string) {
  return /^\s*(?:\[[^\]\n]*\]\()?https?:\/\//.test(line);
}
