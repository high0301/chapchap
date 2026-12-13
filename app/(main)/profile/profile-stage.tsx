"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { animate } from "animejs";
import { ChevronDown, ChevronUp, Expand, Move, Pencil, Plus } from "lucide-react";
import { Avatar } from "@/app/components/avatar";
import { Button, ButtonLink } from "@/app/components/button";
import { PORTRAIT_WIDTHS, type CharacterProfile } from "@/lib/types";
import { savePortraitOffset, saveProfileSides } from "./actions";
import { EmojiText } from "@/app/components/emoji-text";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useReadOnly } from "@/app/components/read-only";
import type { BgmTrack } from "@/lib/bgm-shared";
import { PageBgm } from "../page-bgm";

type Side = "l" | "r";
type Pair = [number | null, number | null];
type Offset = { x: number; y: number };
type Props = {
  /** 이 프로필 게시판 (배포용: 좌/우 조합을 게시판마다 기억한다) */
  spaceId: number;
  profiles: CharacterProfile[];
  meId: number;
  /** 서버가 정한 첫 조합 (주소 > 저장값 > 기본값) */
  initial: Pair;
  /** 저장돼 있는 조합 (모두 같이 봄). 아무도 고른 적 없으면 null */
  saved: Pair | null;
  /** 캐릭터별 BGM */
  bgm: Record<number, BgmTrack[]>;
};

export function ProfileStage({ spaceId, profiles, meId, initial, saved, bgm }: Props) {
  const [pair, setPair] = useState<Pair>(initial);
  // 방문자는 이 화면에서만 조합을 바꿔 보고, 모두가 같이 보는 조합에는 저장하지 않는다.
  const readOnly = useReadOnly();
  // 서버에 저장돼 있는 값. undefined 는 아직 아무도 고른 적 없음 → 첫 저장은 두 쪽을 다 보낸다.
  const lastSaved = useRef<[number | null | undefined, number | null | undefined]>(saved ?? [undefined, undefined]);

  // 보이는 조합이 저장된 것과 다르면 바뀐 쪽만 저장한다. 모두가 이 조합을 같이 본다.
  useEffect(() => {
    // 등록·수정 후 ?l=&r= 로 돌아왔으면 주소를 비운다. 남겨 두면 새로고침할 때 그사이 다른 사람이 고른 조합을 옛 값으로 되돌린다.
    if (window.location.search) window.history.replaceState(null, "", `/profile?s=${spaceId}`);
    if (readOnly) return;

    const [sl, sr] = lastSaved.current;
    const changes: { l?: number | null; r?: number | null } = {};
    if (pair[0] !== sl) changes.l = pair[0];
    if (pair[1] !== sr) changes.r = pair[1];
    if (changes.l === undefined && changes.r === undefined) return;
    const prev = lastSaved.current;
    lastSaved.current = [pair[0], pair[1]];
    saveProfileSides(spaceId, changes).catch(() => {
      lastSaved.current = prev; // 실패하면 다음 변경 때 다시 시도
    });
  }, [pair, spaceId, readOnly]);

  // 이 화면에서 옮긴 이미지 위치. 다른 캐릭터를 골랐다 돌아와도 옮긴 자리에 서도록 서버 값 위에 덮는다.
  const [moved, setMoved] = useState<Record<number, Offset>>({});
  const byId = (id: number | null) => {
    const p = id === null ? undefined : profiles.find((p) => p.id === id);
    if (!p) return null;
    const m = moved[p.id];
    return m ? { ...p, portraitX: m.x, portraitY: m.y } : p;
  };
  const move = (id: number, o: Offset) => {
    setMoved((prev) => ({ ...prev, [id]: o }));
    savePortraitOffset(id, o.x, o.y).catch(() => {});
  };
  const set = (side: Side) => (id: number | null) =>
    setPair(([l, r]) => (side === "l" ? [id, r] : [l, id]));

  // 왼쪽 캐릭터 곡 다음에 오른쪽 캐릭터 곡을 이어서 튼다
  const bgmTracks = useMemo(
    () => (pair[0] === pair[1] ? [pair[0]] : pair).flatMap((id) => (id === null ? [] : (bgm[id] ?? []))),
    [pair, bgm],
  );

  return (
    <div className="grid min-h-0 flex-1 grid-cols-2">
      <PageBgm id="profile" label="Character BGM" tracks={bgmTracks} />
      <Slot
        side="l"
        character={byId(pair[0])}
        spaceId={spaceId}
        otherId={pair[1]}
        profiles={profiles}
        meId={meId}
        onSelect={set("l")}
        onMove={move}
      />
      <Slot
        side="r"
        character={byId(pair[1])}
        spaceId={spaceId}
        otherId={pair[0]}
        profiles={profiles}
        meId={meId}
        onSelect={set("r")}
        onMove={move}
      />
    </div>
  );
}

function Slot({
  spaceId,
  side,
  character,
  otherId,
  profiles,
  meId,
  onSelect,
  onMove,
}: {
  spaceId: number;
  side: Side;
  character: CharacterProfile | null;
  otherId: number | null;
  profiles: CharacterProfile[];
  meId: number;
  onSelect: (id: number | null) => void;
  onMove: (id: number, o: Offset) => void;
}) {
  const left = side === "l";
  const stageRef = useRef<HTMLDivElement>(null);
  // 방문자에게는 등록 버튼을 숨긴다. (고치기 링크는 내 캐릭터에만 나오므로 방문자에게는 원래 안 보인다)
  const readOnly = useReadOnly();
  const [open, setOpen] = useState<"viewer" | "sheet" | null>(null);
  const keep = `${otherId !== null ? `&keep=${otherId}` : ""}&space=${spaceId}`;
  // 데스크톱에서 프로필 박스를 접어 이미지를 가리지 않게 한다. (모바일은 원래 접혀 있다)
  const [folded, setFolded] = useState(false);
  // 이미지 위치 편집 중이면 옮기는 중인 위치. 편집 → 끌어 옮기기 → 확정 순서로만 바뀐다.
  const [draft, setDraft] = useState<Offset | null>(null);
  const canMove = !readOnly && character?.ownerId === meId && !!character?.portraitUrl;

  // 캐릭터가 바뀌면 이미지는 가운데 쪽에서, 프로필 박스는 아래에서 살짝 들어온다.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const figure = stage.querySelector("[data-figure]");
    const box = stage.querySelector("[data-box]");
    const anims = [
      figure &&
        animate(figure, {
          opacity: [0, 1],
          translateX: [left ? 24 : -24, 0],
          duration: 700,
          ease: "outCubic",
        }),
      box && animate(box, { opacity: [0, 1], translateY: [14, 0], duration: 600, delay: 90, ease: "outCubic" }),
    ];
    return () => anims.forEach((a) => a?.revert());
  }, [character?.id, left]);

  // 캐릭터가 바뀌면 열려 있던 창을 닫는다.
  const [shownId, setShownId] = useState(character?.id);
  if (shownId !== character?.id) {
    setShownId(character?.id);
    setOpen(null);
    setDraft(null);
  }

  // 소유자별로 묶은 선택지
  const groups = new Map<number, { name: string; items: CharacterProfile[] }>();
  for (const p of profiles) {
    const g = groups.get(p.ownerId) ?? { name: p.ownerId === meId ? `${p.ownerName} (나)` : p.ownerName, items: [] };
    g.items.push(p);
    groups.set(p.ownerId, g);
  }

  // 데스크톱은 프로필 박스가 늘 떠 있으니 이미지를 누르면 원본을, 모바일은 숨겨 둔 프로필 카드를 띄운다.
  const onFigure = () => setOpen(window.matchMedia("(min-width: 768px)").matches ? "viewer" : "sheet");

  return (
    <section
      // 두 칸 모두 투명한 1px 테두리를 둬서 안쪽 폭을 똑같이 맞춘다 (이미지 크기가 칸 폭을 따르므로). 배포용: 가운데 선은 없앴다.
      className={`relative flex min-h-0 min-w-0 flex-col ${left ? "border-r border-transparent" : "border-l border-transparent"}`}
      aria-label={left ? "왼쪽 캐릭터" : "오른쪽 캐릭터"}
    >
      {/* 상단: 바깥쪽 모서리에 등록 버튼, 그 옆(모바일은 아래)에 캐릭터 선택 */}
      <div
        className={`z-20 flex flex-col gap-2 px-3 pt-4 md:flex-row md:items-center md:gap-4 md:px-10 md:pt-10 ${
          left ? "items-start" : "items-end md:flex-row-reverse"
        }`}
      >
        {!readOnly && (
          <ButtonLink href={`/characters/new?slot=${side}${keep}`} size="sm" className="shrink-0 gap-1 rounded-full border-transparent bg-paper/80 shadow-sm backdrop-blur-sm hover:bg-paper">
            <Plus aria-hidden className="size-3.5" />
            등록
          </ButtonLink>
        )}
        {/* 배포용: 떠 있는 둥근 알약 모양 고르기 */}
        <div className="relative w-full min-w-0 md:w-auto md:max-w-60">
          <select
            value={character?.id ?? ""}
            onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
            aria-label="캐릭터 선택"
            className="h-8 w-full min-w-0 cursor-pointer appearance-none truncate rounded-full bg-paper/80 pr-8 pl-3.5 text-sm font-medium text-ink shadow-sm backdrop-blur-sm transition-colors hover:bg-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
          <option value="">비우기</option>
          {[...groups].map(([ownerId, g]) => (
            <optgroup key={ownerId} label={g.name}>
              {g.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted" />
        </div>
      </div>

      {/* 이미지가 칸보다 크게 그려질 수 있어 칸 밖은 숨긴다 */}
      <div ref={stageRef} className="@container relative min-h-0 flex-1 overflow-hidden">
        {character ? (
          <>
            <Figure
              character={character}
              left={left}
              offset={draft ?? { x: character.portraitX, y: character.portraitY }}
              onOpen={onFigure}
              onDrag={draft ? setDraft : undefined}
            />
            {draft ? (
              <PositionBar
                onReset={() => setDraft({ x: 0, y: 0 })}
                onCancel={() => setDraft(null)}
                onDone={() => {
                  onMove(character.id, draft);
                  setDraft(null);
                }}
              />
            ) : folded ? (
              <ProfileTab
                character={character}
                onOpen={() => setFolded(false)}
                className={`top-[8%] max-md:hidden ${left ? "left-[6%]" : "right-[6%]"}`}
              />
            ) : (
              <ProfileBox
                character={character}
                mine={character.ownerId === meId}
                keep={keep}
                side={side}
                className={`absolute top-[8%] max-h-[78%] w-[min(340px,52%)] max-md:hidden ${left ? "left-[6%]" : "right-[6%]"}`}
                onFold={() => setFolded(true)}
                onEditPosition={canMove ? () => setDraft({ x: character.portraitX, y: character.portraitY }) : undefined}
              />
            )}
            {!draft && (
              <ProfileTab
                character={character}
                onOpen={() => setOpen("sheet")}
                className={`bottom-3 md:hidden ${left ? "left-3" : "right-3"}`}
              />
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-4 md:p-10">
            <p className="text-center text-sm leading-relaxed text-muted">
              {readOnly ? (
                "위에서 캐릭터를 고르세요."
              ) : (
                <>
                  위에서 캐릭터를 고르거나
                  <br />
                  새로 등록하세요.
                </>
              )}
            </p>
          </div>
        )}
      </div>

      {character?.portraitUrl && open === "viewer" && (
        <ImageViewer src={character.portraitUrl} alt={`${character.name} 전신 이미지`} onClose={() => setOpen(null)} />
      )}
      {character && open === "sheet" && (
        <ProfileSheet onClose={() => setOpen(null)}>
          <ProfileBox
            character={character}
            mine={character.ownerId === meId}
            keep={keep}
            side={side}
            className="max-h-[78dvh] w-full bg-paper/85"
            onOriginal={character.portraitUrl ? () => setOpen("viewer") : undefined}
            onEditPosition={
              canMove
                ? () => {
                    setOpen(null);
                    setDraft({ x: character.portraitX, y: character.portraitY });
                  }
                : undefined
            }
          />
        </ProfileSheet>
      )}
    </section>
  );
}

/**
 * 전신 이미지. 화면 가운데(가름선) 쪽으로 모인다.
 * 데스크톱은 칸 높이보다 크게 그려 위쪽이 화면을 채우고, 아래(다리 쪽)는 잘려도 된다.
 * 두 이미지는 언제나 칸 높이에 똑같이 맞춰 비율 차이 없이 나란히 선다.
 * 칸보다 넓은 그림도 줄이지 않고 바깥쪽이 잘린다 (태블릿 세로처럼 칸이 좁을 때 한쪽만 작아지지 않도록).
 * 데스크톱·태블릿은 높이를 칸 너비의 2.2배까지로 묶어, 좁고 긴 칸에서 그림이 지나치게 커지지 않게 한다.
 * 위치 편집 중(onDrag)에는 이미지를 끌어 옮긴다. 위치는 이미지 크기에 대한 % 라 화면이 달라도 같은 자리에 선다.
 */
function Figure({
  character,
  left,
  offset,
  onOpen,
  onDrag,
}: {
  character: CharacterProfile;
  left: boolean;
  offset: Offset;
  onOpen: () => void;
  onDrag?: (o: Offset) => void;
}) {
  const url = character.portraitUrl;
  // 끌기 시작점
  const drag = useRef<{ px: number; py: number; w: number; h: number; from: Offset }>(null);

  const dragHandlers = onDrag && {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      const r = e.currentTarget.getBoundingClientRect();
      drag.current = { px: e.clientX, py: e.clientY, w: r.width, h: r.height, from: offset };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const d = drag.current;
      if (!d) return;
      const clamp = (v: number) => Math.round(Math.max(-100, Math.min(100, v)) * 10) / 10;
      onDrag({
        x: clamp(d.from.x + ((e.clientX - d.px) / d.w) * 100),
        y: clamp(d.from.y + ((e.clientY - d.py) / d.h) * 100),
      });
    },
    onPointerUp: () => (drag.current = null),
    onPointerCancel: () => (drag.current = null),
  };

  return (
    <div
      data-figure
      className={`pointer-events-none absolute inset-x-0 top-2 bottom-0 flex items-end select-none md:top-[3%] md:bottom-auto md:h-[min(130%,220cqw)] md:w-[88%] md:items-start ${
        left ? "justify-end md:right-0 md:left-auto" : "justify-start md:right-auto md:left-0"
      }`}
    >
      {url ? (
        // 이미지가 그려진 폭만큼만 감싸서, 블러가 빈 여백이 아니라 그림의 가름선 쪽 끝에 걸리게 한다.
        <button
          type="button"
          onClick={onDrag ? undefined : onOpen}
          {...dragHandlers}
          aria-label={onDrag ? `${character.name} 이미지 위치 옮기기` : `${character.name} 프로필 보기`}
          style={{ transform: `translate(${offset.x}%, ${offset.y}%)` }}
          className={`pointer-events-auto relative h-full shrink-0 focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-ink ${
            onDrag ? "cursor-grab touch-none outline-1 outline-offset-2 outline-ink/40 outline-dashed active:cursor-grabbing" : "cursor-pointer"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${url}&w=800`}
            srcSet={PORTRAIT_WIDTHS.map((w) => `${url}&w=${w} ${w}w`).join(", ")}
            sizes="(min-width: 768px) 44vw, 50vw"
            alt={`${character.name} 전신 이미지`}
            className="h-full w-auto max-w-none object-contain object-bottom md:object-top"
            draggable={false}
          />
          {/* 프로필 박스 쪽(바깥쪽) 가장자리를 점점 흐리게 (데스크톱만) */}
          <div className="edge-blur max-md:hidden" data-side={left ? "r" : "l"} aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} />
            ))}
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${character.name} 프로필 보기`}
          className="pointer-events-auto mx-auto mb-[12%] flex aspect-[3/5] w-[70%] max-w-64 cursor-pointer items-center justify-center self-center rounded-lg bg-wash/70 md:pointer-events-none md:mb-[8%] md:h-[50%] md:w-[55%] md:self-end"
        >
          <Avatar character={character} size={96} />
        </button>
      )}
    </div>
  );
}

/** 이미지 위치 편집 중에 칸 아래에 뜨는 버튼들. 확정해야 저장된다. */
function PositionBar({ onReset, onCancel, onDone }: { onReset: () => void; onCancel: () => void; onDone: () => void }) {
  return (
    <div className="box-pop absolute inset-x-3 bottom-3 z-30 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-paper/85 px-3 py-2 backdrop-blur-md md:inset-x-auto md:left-1/2 md:-translate-x-1/2">
      <p className="w-full text-center text-xs text-ink-soft md:w-auto">이미지를 끌어 위치를 옮기세요</p>
      <Button size="sm" variant="subtle" onClick={onReset}>
        초기화
      </Button>
      <Button size="sm" variant="subtle" onClick={onCancel}>
        취소
      </Button>
      <Button size="sm" variant="solid" onClick={onDone}>
        확정
      </Button>
    </div>
  );
}

/**
 * 프로필 카드가 있음을 알리는 작은 박스.
 * 모바일은 이미지 바깥쪽 아래 모서리에서 시트를 열고, 데스크톱은 접어 둔 프로필 박스 자리에서 박스를 다시 편다.
 */
function ProfileTab({
  character,
  onOpen,
  className,
}: {
  character: CharacterProfile;
  onOpen: () => void;
  /** 위치·보이는 화면 */
  className: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`absolute z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-2 box-pop rounded-full bg-paper/85 py-1 pr-3.5 pl-1 text-left backdrop-blur-md transition-colors hover:bg-wash active:bg-wash ${className}`}
    >
      <Avatar character={character} size={28} className="rounded-full" />
      <span className="min-w-0">
        <span className="block text-[10px] leading-tight text-muted">프로필</span>
        <span className="block truncate text-[13px] leading-tight font-semibold">{character.name}</span>
      </span>
    </button>
  );
}

/** 모바일: 프로필 카드를 화면 아래에서 덮어 올린다. 바깥을 누르거나 Esc 로 닫는다. (배포용: shadcn/ui Sheet) */
function ProfileSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="max-h-[90dvh] gap-0 overflow-y-auto border-0 bg-transparent p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-ink shadow-none"
      >
        <SheetTitle className="sr-only">프로필</SheetTitle>
        <SheetDescription className="sr-only">캐릭터 프로필</SheetDescription>
        <div className="flex justify-end pb-2">
          <button type="button" onClick={onClose} className="label-caps px-1 text-[10px] text-ink-soft hover:text-ink">
            Close
          </button>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** 잘리지 않은 원본 이미지를 화면에 맞춰 띄운다. 아무 데나 누르거나 Esc 로 닫는다. (배포용: shadcn/ui Dialog) */
function ImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        onClick={onClose}
        className="block h-dvh w-screen max-w-none cursor-pointer rounded-none border-0 bg-paper/85 p-0 shadow-none backdrop-blur-sm sm:max-w-none"
      >
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <DialogDescription className="sr-only">원본 이미지. 아무 데나 누르면 닫힙니다.</DialogDescription>
        <div className="flex size-full items-center justify-center p-4 md:p-10">
          {/* 크기를 지정하지 않으면 저장해 둔 원본을 그대로 받는다 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="max-h-full max-w-full object-contain select-none" draggable={false} />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="label-caps absolute top-4 right-4 text-[10px] text-muted hover:text-ink md:top-6 md:right-6"
        >
          Close
        </button>
      </DialogContent>
    </Dialog>
  );
}

/** 프로필 박스. 데스크톱은 바깥쪽에서 이미지에 겹쳐 놓이고, 모바일은 시트 안에 뜬다. */
function ProfileBox({
  character,
  mine,
  keep,
  side,
  className,
  onOriginal,
  onFold,
  onEditPosition,
}: {
  character: CharacterProfile;
  mine: boolean;
  keep: string;
  side: Side;
  className: string;
  /** 모바일 시트에서 원본 이미지 보기 */
  onOriginal?: () => void;
  /** 데스크톱에서 박스 접기 */
  onFold?: () => void;
  /** 전신 이미지 위치 편집 시작 (내 캐릭터) */
  onEditPosition?: () => void;
}) {
  const meta = [
    ["나이", character.age],
    ["성별", character.gender],
    ["키", character.height],
  ] as const;

  return (
    <article
      data-box
      className={`box-pop z-10 flex flex-col overflow-hidden rounded-xl bg-paper/60 backdrop-blur-md ${className}`}
    >
      {/* 배포용: 머리(주인 칩 + 이름) · 나이/성별/키 칸 · 서술 · 아래쪽 알약 버튼 */}
      <header className="relative px-5 pt-5 pb-3">
        {onFold && (
          <button
            type="button"
            onClick={onFold}
            aria-label="프로필 접기"
            title="접기"
            className="absolute top-3.5 right-3.5 flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
          >
            <ChevronUp aria-hidden className="size-4" />
          </button>
        )}
        <span className="inline-block rounded-full bg-wash px-2 py-0.5 text-[10.5px] text-ink-soft">{character.ownerName}</span>
        <h2 className="mt-2 text-[24px] leading-tight font-semibold tracking-tight break-keep">{character.name}</h2>
      </header>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {/* 칸 폭이 좁아도 값이 잘리지 않게 내용만큼의 칸을 줄바꿈해 늘어놓는다 */}
        <dl className="flex flex-wrap gap-1.5">
          {meta.map(([label, value]) => (
            <div key={label} className="min-w-14 grow rounded-lg bg-wash/80 px-3 py-2">
              <dt className="text-[10.5px] text-muted">{label}</dt>
              <dd className="mt-0.5 text-sm font-medium break-all" title={value ?? undefined}>
                {value || <span className="font-normal text-muted">—</span>}
              </dd>
            </div>
          ))}
        </dl>

        <Section label="외관" text={character.appearance} />
        <Section label="자유 서술" text={character.description} />
      </div>

      {(mine || onOriginal) && (
        <footer className="flex justify-end gap-2 px-4 pt-1 pb-4">
          {onEditPosition && (
            <button
              type="button"
              onClick={onEditPosition}
              className="flex h-8 items-center gap-1.5 rounded-full bg-wash px-3 text-xs text-ink-soft transition-colors hover:bg-line-soft hover:text-ink"
            >
              <Move aria-hidden className="size-3.5" />
              위치
            </button>
          )}
          {onOriginal && (
            <button
              type="button"
              onClick={onOriginal}
              className="flex h-8 items-center gap-1.5 rounded-full bg-wash px-3 text-xs text-ink-soft transition-colors hover:bg-line-soft hover:text-ink"
            >
              <Expand aria-hidden className="size-3.5" />
              원본 보기
            </button>
          )}
          {mine && (
            <Link
              href={`/characters/${character.id}/edit?slot=${side}${keep}`}
              className="flex h-8 items-center gap-1.5 rounded-full bg-wash px-3 text-xs text-ink-soft transition-colors hover:bg-line-soft hover:text-ink"
            >
              <Pencil aria-hidden className="size-3.5" />
              수정
            </Link>
          )}
        </footer>
      )}
    </article>
  );
}

function Section({ label, text }: { label: string; text: string | null }) {
  return (
    <section className="pt-5">
      <h3 className="text-[11.5px] font-medium text-muted">{label}</h3>
      <p className="mt-1 text-[14px] leading-[1.85] whitespace-pre-wrap text-ink">
        {text ? <EmojiText text={text} /> : <span className="text-muted">—</span>}
      </p>
    </section>
  );
}
