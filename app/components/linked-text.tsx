"use client";

import { splitLinks } from "@/lib/chat-links";
import { EmojiText } from "./emoji-text";

/**
 * 글 속 https://… 주소와 [글자](주소) 를 링크로 그린다 (아카이브 대화). 나머지 글자는 커스텀 이모지까지 바꿔 보여 준다.
 * 링크는 새 탭으로 연다. 배포용: 게시물 링크처럼 링크 색 알약으로 감싼다 (app/theme.css .link-tint).
 */
export function LinkedText({ text }: { text: string }) {
  const parts = splitLinks(text);
  if (parts.length === 1 && !parts[0].url) return <EmojiText text={text} />;
  return parts.map((p, i) =>
    p.url ? (
      <a
        key={i}
        href={p.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        // 맨 주소는 길어서 아무 데서나 줄을 바꾼다
        className={`link-tint mx-0.5 px-2 py-px box-decoration-clone ${/^https?:\/\//.test(p.text) ? "break-all" : ""}`}
      >
        <EmojiText text={p.text} />
      </a>
    ) : (
      <EmojiText key={i} text={p.text} />
    ),
  );
}
