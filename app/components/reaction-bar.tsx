"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { cx } from "@/lib/cx";
import { reloadCustomEmojis, useCustomEmojis } from "./custom-emoji-store";
import { CustomEmojiImg } from "./custom-emoji-img";
import { REACTIONS, customEmojiIdOf, customEmojiUrl, type CustomEmoji, type Reaction, type ReactionKey } from "@/lib/types";

/**
 * 댓글·메모 아래의 이모지 반응 줄 (아카이브·문서·로그 공용). 눌린 반응은 개수와 함께 보이고, 웃는 얼굴 버튼으로 기본 6가지 중에 고른다.
 * 회원이 올린 커스텀 이모지는 고르는 줄 끝의 + 로 펼쳐서 이름·분류로 찾아 고른다.
 * 같은 반응을 다시 누르면 뺀다. 서버 응답을 기다리지 않고 먼저 바꿔 보여 준다.
 */
export function ReactionBar({
  reactions,
  meId,
  onToggle,
  className,
}: {
  reactions: Reaction[];
  meId: number;
  onToggle: (key: ReactionKey) => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [, start] = useTransition();
  const [shown, toggleShown] = useOptimistic(reactions, (list, { key, emojiName }: { key: ReactionKey; emojiName?: string }) =>
    list.some((r) => r.key === key && r.userId === meId)
      ? list.filter((r) => !(r.key === key && r.userId === meId))
      : [...list, { key, userId: meId, userName: null, emojiName }],
  );
  const ref = useRef<HTMLDivElement>(null);
  // '크게 노출'로 올린 커스텀 이모지는 반응으로도 크게 보인다. 반응에는 이모지 번호만 오므로 화면이 받아 둔 목록에서 찾는다.
  const emojis = useCustomEmojis();
  const bigIds = new Set((emojis ?? []).filter((e) => e.big).map((e) => e.id));

  function close() {
    setOpen(false);
    setMore(false);
  }

  // 고르는 줄은 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function toggle(key: ReactionKey, emojiName?: string) {
    close();
    start(async () => {
      toggleShown({ key, emojiName });
      await onToggle(key);
    });
  }

  // 기본 반응은 정해진 순서로, 커스텀 이모지는 처음 눌린 순서로 묶는다.
  const builtin = REACTIONS.map((r) => ({ key: r.key as ReactionKey, label: r.label as string, emoji: r.emoji as string | null }));
  const custom = [...new Set(shown.map((r) => r.key).filter((k) => customEmojiIdOf(k)))].map((key) => ({
    key,
    label: `:${shown.find((r) => r.key === key)?.emojiName ?? "?"}:`,
    emoji: null,
  }));
  const groups = [...builtin, ...custom]
    .map((r) => ({ ...r, users: shown.filter((x) => x.key === r.key) }))
    .filter((g) => g.users.length > 0);

  return (
    <div ref={ref} className={cx("flex flex-wrap items-center gap-1", className)}>
      {groups.map((g) => {
        const mine = g.users.some((u) => u.userId === meId);
        const names = g.users.map((u) => (u.userId === meId ? "나" : (u.userName ?? "알 수 없음"))).join(", ");
        return (
          <button
            key={g.key}
            type="button"
            onClick={() => toggle(g.key, g.emoji ? undefined : g.label.slice(1, -1))}
            aria-pressed={mine}
            aria-label={`${g.label} ${g.users.length}`}
            title={`${g.label} · ${names}`}
            className={g.emoji ? reactionPillClass(mine) : customReactionClass(mine)}
          >
            {g.emoji ? <span className="text-[13px] leading-none">{g.emoji}</span> : <CustomEmojiImage reactionKey={g.key} name={g.label} bigIds={bigIds} />}
            <span className={g.emoji ? undefined : customCountClass(mine)}>{g.users.length}</span>
          </button>
        );
      })}

      {open ? (
        <div
          role="group"
          aria-label="반응 고르기"
          className="flex h-6 items-center rounded-full bg-paper px-0.5 shadow-md"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
          }}
        >
          {REACTIONS.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => toggle(r.key)}
              aria-label={r.label}
              title={r.label}
              className="flex h-5 w-6 items-center justify-center rounded-full text-[13px] leading-none transition-transform hover:scale-125 focus-visible:scale-125"
            >
              {r.emoji}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            aria-label="커스텀 이모지"
            title="커스텀 이모지"
            className={cx(
              "flex h-5 w-6 items-center justify-center rounded-full text-[13px] leading-none",
              more ? "bg-ink text-paper" : "text-muted hover:text-ink",
            )}
          >
            +
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="반응 달기"
          title="반응 달기"
          className="flex h-6 items-center rounded-full px-1.5 text-muted hover:bg-wash hover:text-ink"
        >
          <SmileGlyph />
        </button>
      )}

      {open && more && <CustomEmojiPicker onPick={(e) => toggle(`c:${e.id}`, e.name)} onClose={close} />}
    </div>
  );
}

/** 기본 반응의 알약 모양 */
const reactionPillClass = (mine: boolean) =>
  cx(
    "flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] tabular-nums transition-colors",
    mine ? "border-transparent bg-line-soft text-ink" : "border-transparent bg-wash text-muted hover:bg-line-soft hover:text-ink",
  );
/**
 * 커스텀 이모지 반응은 알약 없이 이모지 그대로 띄운다. 반응 줄 높이(24px)를 꽉 채워 텍스트 내 크기와 비슷하게 보인다.
 * 내가 단 것은 개수를 진하게 쓰고 밑줄을 그어 구분한다. 눌린 반응 줄과 설정의 미리보기가 같이 쓴다.
 */
const customReactionClass = (mine: boolean) =>
  cx(
    "group flex min-h-6 items-center gap-0.5 px-0.5 text-[11px] tabular-nums transition-colors",
    mine ? "text-ink" : "text-muted hover:text-ink",
  );
const customCountClass = (mine: boolean) => cx(mine && "font-semibold underline decoration-1 underline-offset-2");
/** 반응 줄 높이(24px). 가로로 긴 것도 높이는 같고 너비만 128px 까지 늘어난다. */
const REACTION_IMAGE = {
  className: "object-contain transition-transform group-hover:scale-110",
  normal: "h-6 w-auto",
  wide: "h-6 w-auto max-w-32",
};
/** '크게 노출': 글 속과 같이 64x64 칸 안에 비율을 지켜 맞춘다 (가로로 긴 것은 너비 64). */
const BIG_REACTION_IMAGE = {
  className: REACTION_IMAGE.className,
  normal: "h-16 w-auto max-w-16",
  wide: "h-auto w-16",
};
const reactionImage = (big: boolean) => (big ? BIG_REACTION_IMAGE : REACTION_IMAGE);

function CustomEmojiImage({ reactionKey, name, bigIds }: { reactionKey: ReactionKey; name: string; bigIds: Set<number> }) {
  const id = customEmojiIdOf(reactionKey);
  if (!id) return null;
  return <CustomEmojiImg src={customEmojiUrl(id)} alt={name} {...reactionImage(bigIds.has(id))} />;
}

/** 반응으로 달렸을 때의 모습 미리보기 (누르는 기능 없음) */
export function CustomReactionPreview({ src, name, count, big = false }: { src: string; name: string; count: number; big?: boolean }) {
  return (
    <span className={cx(customReactionClass(false), "pointer-events-none")} title={`:${name}:`}>
      <CustomEmojiImg src={src} alt="" {...reactionImage(big)} />
      {count}
    </span>
  );
}

/** 반응 줄 아래로 펼쳐지는 커스텀 이모지 고르기. 이름·분류로 찾고, 분류별로 묶어 보인다. */
function CustomEmojiPicker({ onPick, onClose }: { onPick: (e: CustomEmoji) => void; onClose: () => void }) {
  const emojis = useCustomEmojis();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  // 그사이 누가 새로 올렸을 수 있으니 열 때마다 뒤에서 새로 받는다.
  useEffect(() => {
    reloadCustomEmojis().catch(() => setFailed(true));
  }, []);

  const q = query.trim().toLowerCase().replace(/^:|:$/g, "");
  const list = (emojis ?? []).filter((e) => !q || e.name.includes(q) || e.category.toLowerCase().includes(q));
  const groups = new Map<string, CustomEmoji[]>();
  for (const e of list) groups.set(e.category, [...(groups.get(e.category) ?? []), e]);

  return (
    <div
      className="basis-full box-pop bg-paper p-2"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // 찾은 것이 있으면 Enter 로 첫 번째를 고른다.
          if (e.key === "Enter" && list[0]) {
            e.preventDefault();
            onPick(list[0]);
          }
        }}
        placeholder="이름·분류 검색"
        aria-label="커스텀 이모지 검색"
        autoFocus
        className="w-full border-b border-line-soft bg-transparent px-1 py-1 text-xs focus:border-ink focus:outline-none"
      />
      <div className="thin-scroll mt-1 max-h-44 overflow-y-auto">
        {emojis === null ? (
          <p className="px-1 py-2 text-[11px] text-muted">{failed ? "불러오지 못했습니다." : "불러오는 중…"}</p>
        ) : list.length === 0 ? (
          <p className="px-1 py-2 text-[11px] text-muted">
            {emojis.length === 0 ? (
              <>
                아직 없습니다.{" "}
                <Link href="/settings" className="underline hover:text-ink">
                  Settings
                </Link>
                에서 올릴 수 있습니다.
              </>
            ) : (
              "찾는 이모지가 없습니다."
            )}
          </p>
        ) : (
          [...groups].map(([category, items]) => (
            <div key={category} className="mt-1">
              {category && <p className="px-1 text-[10px] text-muted">{category}</p>}
              <div className="flex flex-wrap">
                {items.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onPick(e)}
                    aria-label={`:${e.name}:`}
                    title={`:${e.name}:`}
                    className="flex h-8 min-w-8 items-center justify-center rounded px-0.5 transition-transform hover:scale-125 hover:bg-wash focus-visible:scale-125"
                  >
                    <CustomEmojiImg
                      src={customEmojiUrl(e.id)}
                      alt=""
                      loading="lazy"
                      className="object-contain"
                      normal="size-6"
                      wide="h-6 w-auto max-w-24"
                    />
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** 웃는 얼굴 + 더하기 */
function SmileGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <path d="M13.4 7.2A5.5 5.5 0 1 1 8.8 2.6" />
      <path d="M5.2 9.3c.7 1 1.6 1.5 2.6 1.5s1.9-.5 2.6-1.5" />
      <path d="M5.8 6.2h.01M9.8 6.2h.01" strokeWidth="1.6" />
      <path d="M13 1.5v3.5M11.25 3.25h3.5" />
    </svg>
  );
}
