"use client";

import { customEmojiTokenRe, customEmojiUrl } from "@/lib/types";
import { useCustomEmojiMap } from "./custom-emoji-store";
import { CustomEmojiImg } from "./custom-emoji-img";

/** 글 속의 :이름: 을 커스텀 이모지 그림으로 바꿔 보여 준다. 없는 이름은 글자 그대로 둔다. */
export function EmojiText({ text }: { text: string }) {
  const emojis = useCustomEmojiMap();
  if (emojis.size === 0 || !text.includes(":")) return text;

  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(customEmojiTokenRe())) {
    const e = emojis.get(m[1]);
    if (!e) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<InlineEmoji key={m.index} src={customEmojiUrl(e.id)} token={m[0]} />);
    last = m.index + m[0].length;
  }
  if (out.length === 0) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * 글 속에 끼어 보이는 이모지 한 개. 둘레 글자 크기의 1.6배 높이. 설정의 미리보기도 이걸 쓴다.
 * 가로로 긴 것은 원본 크기로, 높이만 2.6em·너비는 글 폭까지로 묶는다.
 */
export function InlineEmoji({ src, token }: { src: string; token: string }) {
  return (
    <CustomEmojiImg
      src={src}
      alt={token}
      title={token}
      className="inline-block align-middle"
      normal="h-[1.6em] w-auto max-w-none"
      wide="h-auto w-auto max-h-[2.6em] max-w-full"
    />
  );
}
