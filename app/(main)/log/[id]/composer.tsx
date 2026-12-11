"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LOG_LINKS_MAX, POST_MAX_LENGTH, characterImageUrl, type BoardLink, type ComposerCharacter, type DieSides, type Post } from "@/lib/types";
import { getInputDevice, isSendKey, subscribeInputDevice, type SendKeys } from "@/lib/send-key";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { Button } from "@/app/components/button";
import { LinkFields } from "@/app/components/link-fields";
import { DiceTray, groupDice } from "./dice-tray";
import { ExpressionTags, type Look } from "./expression-tags";
import { SpeakerPicker, type Speaker } from "./speaker-picker";
import { ArrowUp } from "lucide-react";

type Props = {
  logId: number;
  characters: ComposerCharacter[];
  /** 글을 올릴 채팅 페이지 (null = 메인) */
  pageId: number | null;
  /** 화면을 나눠 볼 때, 글이 어느 페이지로 가는지 알려 주는 이름. 없으면 표시하지 않는다. */
  pageLabel?: string;
  /** 내 전송 키 설정. 지금 기기(PC / 모바일)에 맞는 쪽을 쓴다. */
  sendKeys: SendKeys;
  onPosted: (post: Post) => void;
};

function storage(key: string) {
  return {
    get() {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(value: string | null) {
      try {
        if (value === null || value === "") localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {}
    },
  };
}

export function Composer({ logId, characters, pageId, pageLabel, sendKeys, onPosted }: Props) {
  const draftStore = storage(`rp:draft:${logId}`);
  const speakerStore = storage(`rp:speaker:${logId}`);

  const [text, setText] = useState("");
  const [speaker, setSpeaker] = useState<Speaker>(
    characters[0] ? { kind: "character", characterId: characters[0].id } : { kind: "narration" },
  );
  const [dice, setDice] = useState<DieSides[]>([]);
  // 링크 칸. null 이면 접혀 있다. 보낸 뒤에는 접는다.
  const [links, setLinks] = useState<BoardLink[] | null>(null);
  // 캐릭터마다 마지막으로 고른 스탠딩/프로필. 보낸 뒤에도 유지되어 같은 표정으로 이어 쓸 수 있다.
  const [looks, setLooks] = useState<Record<number, Look>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const restored = useRef(false);
  const router = useRouter();
  // 전송 키는 설정 → 개인 설정에서 PC / 모바일 따로 고른다. 서버에선 기기를 모르므로 PC 로 그린다.
  const device = useSyncExternalStore(subscribeInputDevice, getInputDevice, () => "pc" as const);
  const sendKey = sendKeys[device];

  // 작성 중이던 글과 마지막 화자를 복원 (장문이 날아가지 않게).
  // localStorage 는 서버 렌더 때 없으므로 하이드레이션 이후 effect 에서 읽는다.
  useEffect(() => {
    const draft = draftStore.get();
    // 하이드레이션이 끝난 뒤에만 읽을 수 있는 값이라 effect 안에서 state 를 채우는 게 맞다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (draft) setText(draft);
    const saved = speakerStore.get();
    if (saved === "narration") setSpeaker({ kind: "narration" });
    else if (saved && characters.some((c) => String(c.id) === saved)) {
      setSpeaker({ kind: "character", characterId: Number(saved) });
    }
    restored.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logId]);

  useEffect(() => {
    if (!restored.current) return;
    const t = setTimeout(() => draftStore.set(text), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  function choose(s: Speaker) {
    setSpeaker(s);
    speakerStore.set(s.kind === "narration" ? "narration" : String(s.characterId));
  }

  const filledLinks = links?.filter((l) => l.url.trim()) ?? [];
  // 주사위만 굴리거나 링크만 걸고 본문 없이 보내는 것도 된다.
  const empty = !text.trim() && dice.length === 0 && filledLinks.length === 0;

  async function send() {
    if (sending || empty) return;
    setSending(true);
    setError(undefined);
    try {
      const res = await fetch(`/api/logs/${logId}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(speaker.kind === "character"
            ? {
                kind: "character",
                characterId: speaker.characterId,
                standingImageId: looks[speaker.characterId]?.standing ?? null,
                avatarImageId: looks[speaker.characterId]?.profile ?? null,
              }
            : { kind: "narration" }),
          body: text,
          pageId,
          // 결과가 아니라 종류·개수만 보낸다. 굴리는 건 서버.
          dice: groupDice(dice),
          links: filledLinks,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "전송에 실패했습니다.");
      onPosted(data.post);
      setText("");
      setDice([]);
      setLinks(null);
      draftStore.set(null);
    } catch (e) {
      setError((e as Error).message === "Failed to fetch" ? "네트워크 오류로 전송하지 못했습니다." : (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const over = text.length > POST_MAX_LENGTH;
  const sendHint = sendKey === "enter" ? "Enter 로 전송 · Shift+Enter 줄바꿈" : "Ctrl+Enter 로 전송";
  const current = speaker.kind === "character" ? characters.find((c) => c.id === speaker.characterId) : undefined;
  const look = (current && looks[current.id]) ?? {};
  // 프로필 표정을 골랐으면 화자 버튼에도 그 사진을 보여 준다.
  const pickerCharacters = characters.map((c) =>
    c.id === current?.id && look.profile ? { ...c, avatarUrl: characterImageUrl(look.profile) } : c,
  );

  return (
    <div className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 md:pb-4">
      {/* 배포용: 아래에 떠 있는 둥근 작성 카드 */}
      <div className="box-pop mx-auto flex max-w-[52rem] items-end gap-3 rounded-2xl bg-paper/95 p-3 backdrop-blur-md">
        <SpeakerPicker characters={pickerCharacters} value={speaker} onChange={choose} />

        <div className="min-w-0 flex-1">
          {current && (
            <ExpressionTags
              images={current.images}
              value={look}
              onChange={(l) => setLooks((m) => ({ ...m, [current.id]: l }))}
              disabled={sending}
            />
          )}
          <DiceTray dice={dice} onChange={setDice} disabled={sending} />
          <div className="overflow-hidden rounded-xl bg-wash/70 transition-colors focus-within:bg-wash">
          {links && (
            <div className="px-4 pt-2 pb-1">
              <LinkFields links={links} onChange={setLinks} max={LOG_LINKS_MAX} />
            </div>
          )}
          <label htmlFor="composer" className="sr-only">
            글쓰기
          </label>
          <AutoTextarea
            id="composer"
            value={text}
            onChange={setText}
            onKeyDown={(e) => {
              if (!isSendKey(e, sendKey)) return;
              e.preventDefault();
              if (!over) send();
            }}
            aria-describedby="composer-hint"
            placeholder={speaker.kind === "narration" ? "지문을 입력하세요" : "대사를 입력하세요"}
            className={`w-full px-4 pt-3 text-[15.5px] leading-[1.85] placeholder:text-muted/70 ${
              speaker.kind === "narration" ? "text-center font-bold" : ""
            }`}
          />
          <div className="flex items-center justify-between gap-3 px-3 pb-2.5">
            <span className={`text-[11px] tabular-nums ${over ? "text-danger" : "text-muted"}`}>
              {error ? <span className="text-danger">{error}</span> : `${text.length.toLocaleString()} / ${POST_MAX_LENGTH.toLocaleString()}`}
            </span>
            <button
              type="button"
              onClick={() => setLinks((l) => (l ? null : [{ label: "", url: "" }]))}
              aria-pressed={links !== null}
              title={links ? "링크 칸 접기 (적은 링크는 빠집니다)" : "링크 걸기"}
              className={`text-[11px] hover:text-ink ${links ? "text-ink" : "text-muted"}`}
            >
              링크{filledLinks.length > 0 && <span className="tabular-nums"> {filledLinks.length}</span>}
            </button>
            {pageLabel && (
              <span className="ml-auto max-w-[10rem] truncate text-[11px] text-muted" title="글이 올라갈 페이지">
                → <span className="text-ink">{pageLabel}</span>
              </span>
            )}
            <span id="composer-hint" className={`${pageLabel ? "" : "ml-auto "}hidden text-[11px] text-muted md:inline`}>
              {sendHint}
            </span>
            <Button
              variant="solid"
              size="sm"
              className="size-9 rounded-full p-0"
              onClick={send}
              disabled={sending || empty || over}
              aria-label={sending ? "전송 중" : "보내기"}
              title="보내기"
            >
              <ArrowUp aria-hidden className={`size-4 ${sending ? "animate-pulse" : ""}`} />
            </Button>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
