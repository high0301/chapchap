"use client";

import { addTransitionType, startTransition, useRef, useState, ViewTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Form from "next/form";
import Link from "next/link";
import { cx } from "@/lib/cx";
import type { ThumbColsState } from "@/lib/thumb-cols";
import { dayKey } from "@/lib/time";
import { BOARD_TAG_MAX, worldImageUrl, type WorldLink, type WorldPostSummary, type WorldTag } from "@/lib/types";
import { EditButton } from "@/app/components/category-bar";
import { EmptyState } from "@/app/components/empty-state";
import { LockMark } from "@/app/components/secret";
import { ThumbList, ThumbRow } from "@/app/components/thumb-list";
import { renameWorldTag } from "./actions";
import { Masonry } from "./masonry";
import {
  boardCropsNow,
  boardViewHeight,
  cardsOutsideNow,
  cardsOutsideOnOpen,
  RelationBoard,
  type BoardCard,
  type BoardMoves,
  type Crop,
} from "./relation-board";
import { VIEWS, type View } from "./view-keys";
import { EmojiText } from "@/app/components/emoji-text";

/** 보기를 바꿀 때 같은 글 카드가 제자리에서 새 자리로 떠서 옮겨 가게 하는 전환 이름 */
const REARRANGE = "world-rearrange";

/** space: 이 월드 게시판 (배포용, 링크에 ?s= 로 붙인다) */
type Filters = { space: number; realm?: number; category?: number; tag?: number; q: string };

/**
 * WORLD 목록의 검색칸·보기 전환·태그·본문. 보기 전환은 서버를 다시 부르지 않고 화면에서 바꿔서,
 * 같은 글 카드가 한 번에 새 자리로 옮겨 가는 전환이 끊기지 않게 한다. 주소의 ?view= 도 함께 바꾼다.
 */
export function WorldViews({
  posts,
  links,
  tags,
  filters,
  initialView,
  canSwitch,
  thumbs,
}: {
  posts: WorldPostSummary[];
  links: WorldLink[];
  tags: WorldTag[];
  filters: Filters;
  initialView: View;
  /** 세계를 하나 골랐을 때만 중요도·연관성 보기를 쓴다 */
  canSwitch: boolean;
  /** 목록 보기를 섬네일 리스트로 (Settings → List Type). null 이면 기본 목록 */
  thumbs: ThumbColsState | null;
}) {
  const [view, setView] = useState<View>(initialView);
  // 화면에서 보기를 바꿨으면 중요도 소제목이 카드가 자리를 잡은 뒤 떠오른다 (처음 열 때는 그냥 보인다).
  const [switched, setSwitched] = useState(false);
  // 연관성 보드에서 끌어 옮긴 자리. 보기를 바꿨다 돌아와도 옮긴 자리에 있게 여기서 들고 있는다.
  const [boardMoves, setBoardMoves] = useState<BoardMoves>(() => new Map());
  // 보기를 바꿀 때 보드 창 밖에 있던(또는 놓일) 카드. 창 밖으로 날아갔다가 갑자기 잘려 사라지는 대신
  // 흐려지며 사라지거나(vanish) 흐린 데서 나타난다(appear).
  const [fade, setFade] = useState<Map<number, Fade>>(() => new Map());
  const body = useRef<HTMLDivElement>(null);
  // 보기를 바꿔 보드를 열 때 미리 어림한 보드 창 높이. 보드가 처음부터 이 높이로 그려지게 넘긴다.
  const [openHeight, setOpenHeight] = useState<number>();
  // 창 경계에 걸쳐 일부만 보이는 카드: 옮겨 가는 동안 경계만큼 조금씩 잘려 들어가거나(보드로) 잘린 데서 드러난다(보드에서).
  // 그래야 전환이 끝나는 순간 바깥 부분이 한 번에 잘려 튀지 않는다. 보드를 떠날 때 잴 수 있는 값은 여기 둔다.
  const crop = useRef<{ toBoard: boolean; before: Map<number, Crop> }>({ toBoard: false, before: new Map() });

  /** 짝지어 옮겨 가는 카드 전환이 시작될 때(onShare) 경계에 걸친 카드의 잘림을 이동과 같은 박자로 맞춘다. */
  const cropOnShare = (id: number) => {
    const { toBoard, before } = crop.current;
    const c = toBoard ? boardCropsNow().get(id) : before.get(id);
    if (!c) return;
    const cut = `inset(${c.top}px ${c.right}px ${c.bottom}px ${c.left}px)`;
    const anim = document.documentElement.animate(
      { clipPath: toBoard ? ["inset(0px 0px 0px 0px)", cut] : [cut, "inset(0px 0px 0px 0px)"] },
      // globals.css 의 ::view-transition-group(.world-card) 이동과 같은 길이·늦춤·속도 곡선
      { duration: 700, delay: 160, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "both", pseudoElement: `::view-transition-image-pair(world-card-${id})` },
    );
    return () => anim.cancel();
  };

  const boardCards: BoardCard[] = posts.map((p) => ({
    id: p.id,
    title: p.title,
    importance: p.importance,
    thumb: p.thumb,
    realm: p.realm?.name ?? null,
    x: p.boardX,
    y: p.boardY,
  }));

  function switchTo(next: View) {
    if (next === view) return;
    const url = new URL(window.location.href);
    if (next === "grid") url.searchParams.delete("view");
    else url.searchParams.set("view", next);

    const nextFade = new Map<number, Fade>();
    let openH: number | undefined;
    if (view === "board") {
      for (const id of cardsOutsideNow()) nextFade.set(id, "appear");
    } else if (next === "board" && body.current) {
      // 보드 창은 본문 자리에 본문 너비로 열린다 (테두리 2px 제외).
      const viewport = { w: body.current.clientWidth - 2, h: boardViewHeight(body.current, boardCards.length) };
      openH = viewport.h;
      for (const id of cardsOutsideOnOpen(boardCards, links, boardMoves, viewport)) nextFade.set(id, "vanish");
    }

    crop.current = { toBoard: next === "board", before: view === "board" ? boardCropsNow() : new Map() };

    // 짝지어 옮겨 가는 카드의 전환 클래스는 떠나는(지금 보이는) 쪽 카드에서 읽힌다.
    // 그래서 흐리게 할 카드 목록을 전환 전에 지금 화면에 먼저 반영해 둔다.
    flushSync(() => setFade(nextFade));

    // 주소 바꾸기도 같은 전환 안에서 해야 Next 라우터의 갱신이 따로 전환을 한 번 더 일으키지 않는다.
    startTransition(() => {
      addTransitionType(REARRANGE);
      setView(next);
      setSwitched(true);
      setOpenHeight(openH);
      window.history.replaceState(null, "", url);
    });
  }

  const href = (tag: number | null) => {
    const p = new URLSearchParams();
    const all = { s: filters.space, realm: filters.realm, category: filters.category, tag, q: filters.q || null, view: view === "grid" ? null : view };
    for (const [k, v] of Object.entries(all)) if (v != null && v !== "") p.set(k, String(v));
    const s = p.toString();
    return s ? `/world?${s}` : "/world";
  };

  return (
    <>
      <div className="-mt-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <Form action="/world" className="flex w-full max-w-md items-center gap-2">
          <input type="hidden" name="s" value={filters.space} />
          {filters.realm && <input type="hidden" name="realm" value={filters.realm} />}
          {filters.category && <input type="hidden" name="category" value={filters.category} />}
          {filters.tag && <input type="hidden" name="tag" value={filters.tag} />}
          {view !== "grid" && <input type="hidden" name="view" value={view} />}
          <input
            name="q"
            defaultValue={filters.q}
            key={filters.q}
            type="search"
            placeholder="제목·내용·태그 검색"
            maxLength={100}
            className="field py-2 text-sm"
          />
          <button type="submit" className="btn h-9 shrink-0 px-3 text-xs">
            검색
          </button>
        </Form>
        <nav aria-label="보기" className="seg flex text-xs">
          {VIEWS.map((v) =>
            !canSwitch && v.key !== "grid" ? (
              <span key={v.key} aria-disabled title="세계를 하나 고르면 쓸 수 있습니다." className="cursor-not-allowed px-3 py-2 text-muted/40">
                {v.label}
              </span>
            ) : (
              <button
                key={v.key}
                type="button"
                aria-pressed={view === v.key}
                onClick={() => switchTo(v.key)}
                className={cx("px-3 py-2 transition-colors", view === v.key ? "bg-ink text-paper" : "text-muted hover:text-ink")}
              >
                {v.label}
              </button>
            ),
          )}
        </nav>
      </div>

      {tags.length > 0 && (
        <nav aria-label="태그로 거르기" className="mb-8 flex flex-wrap items-center gap-1.5 text-[12px]">
          <Chip href={href(null)} on={!filters.tag}>
            모든 태그
          </Chip>
          {tags.map((t) => (
            <Chip key={t.id} href={href(t.id)} on={filters.tag === t.id}>
              #{t.name}
            </Chip>
          ))}
          <EditButton categories={tags} actions={{ rename: renameWorldTag }} maxLength={BOARD_TAG_MAX} label="태그" />
        </nav>
      )}

      {/* 본문이 시작되는 자리(높이 0, 본문 너비). 보드를 열기 전에 보드 창 크기를 어림할 때 쓴다. */}
      <div ref={body} aria-hidden />
      {posts.length === 0 ? (
        <EmptyState>
          {filters.realm || filters.category || filters.tag || filters.q ? "조건에 맞는 글이 없습니다." : "아직 올린 글이 없습니다."}
        </EmptyState>
      ) : view === "board" ? (
        <RelationBoard
          cards={boardCards}
          links={links}
          moved={boardMoves}
          setMoved={setBoardMoves}
          wrap={(id, card) => (
            <Shared id={id} fade={fade.get(id)} onShare={cropOnShare}>
              {card}
            </Shared>
          )}
          reveal={switched}
          openHeight={openHeight}
        />
      ) : view === "tier" ? (
        // 중요도별 층. 층 사이에 옅은 가름선. 소제목과 가름선은 카드가 자리를 잡은 뒤에 떠오른다.
        <div>
          {[5, 4, 3, 2, 1]
            .filter((n) => posts.some((p) => p.importance === n))
            .map((n, i) => {
              const tier = posts.filter((p) => p.importance === n);
              return (
                <section key={n} className="pb-8">
                  {i > 0 && <div aria-hidden className={cx("mb-8 h-px origin-left bg-line-soft", switched && "world-line-in")} />}
                  <h2 className={cx("mb-4 text-xs text-muted tabular-nums", switched && "world-rise-in")}>
                    <span className="font-medium text-ink">중요도 {n}</span> · {tier.length}
                  </h2>
                  <Cards posts={tier} fade={fade} onShare={cropOnShare} />
                </section>
              );
            })}
        </div>
      ) : thumbs ? (
        <ThumbList state={thumbs}>
          {posts.map((p) => (
            <ThumbRow key={p.id} href={`/world/${p.id}`} item={{ ...p, date: dayKey(p.createdAt) }} />
          ))}
        </ThumbList>
      ) : (
        <Cards posts={posts} fade={fade} onShare={cropOnShare} />
      )}
    </>
  );
}

type Fade = "vanish" | "appear";

/**
 * 보기를 바꿀 때만 같은 글 카드끼리 이어서 옮겨 가게 한다. 다른 이동(글 열기 등)에서는 움직이지 않는다.
 * fade 가 있으면 옮겨 가면서 흐려지며 사라지거나 나타난다 (보드 창 밖 카드, globals.css .world-card-vanish/appear).
 */
function Shared({
  id,
  fade,
  onShare,
  children,
}: {
  id: number;
  fade?: Fade;
  /** 짝지어 옮겨 가기 시작할 때 (경계에 걸친 카드 잘림 맞추기) */
  onShare: (id: number) => void | (() => void);
  children: ReactNode;
}) {
  return (
    <ViewTransition
      name={`world-card-${id}`}
      share={{ [REARRANGE]: fade ? `world-card-${fade}` : "world-card", default: "none" }}
      default="none"
      onShare={(_instance, types) => (types.includes(REARRANGE) ? onShare(id) : undefined)}
    >
      {children}
    </ViewTransition>
  );
}

function Cards({
  posts,
  fade,
  onShare,
}: {
  posts: WorldPostSummary[];
  fade: Map<number, Fade>;
  onShare: (id: number) => void | (() => void);
}) {
  return (
    <Masonry>
      {posts.map((p) => (
        <li key={p.id}>
          <Shared id={p.id} fade={fade.get(p.id)} onShare={onShare}>{p.thumb !== null ? <PhotoCard post={p} thumb={p.thumb} /> : <NoteCard post={p} />}</Shared>
        </li>
      ))}
    </Masonry>
  );
}

function Meta({ post }: { post: WorldPostSummary }) {
  const counts = [post.commentCount > 0 && `댓글 ${post.commentCount}`, post.memoCount > 0 && `메모 ${post.memoCount}`].filter(Boolean);
  return (
    <p className="mt-1 truncate text-[11px] text-muted tabular-nums">
      <span className="text-ink">중요도 {post.importance}</span>
      {post.realm && ` · ${post.realm.name}`} · {dayKey(post.createdAt)} · {post.authorName ?? "알 수 없음"}
      {counts.length > 0 && ` · ${counts.join(" · ")}`}
    </p>
  );
}

function Title({ post }: { post: WorldPostSummary }) {
  return (
    <p className="text-sm font-medium">
      {post.category && <span className="mr-1.5 align-[1px] rounded-md bg-wash px-1.5 py-0.5 text-[11px] font-medium text-ink-soft">{post.category.name}</span>}
      {post.secret && <LockMark className="mr-1.5 text-muted" />}
      <span className={cx(post.locked && "text-muted")}>{post.title}</span>
    </p>
  );
}

function Tags({ post }: { post: WorldPostSummary }) {
  if (post.tags.length === 0) return null;
  return <p className="mt-1 truncate text-[11px] text-muted">{post.tags.map((t) => `#${t.name}`).join(" ")}</p>;
}

/** 이미지가 있는 글: 갤러리처럼 이미지를 크게, 제목은 아래 */
function PhotoCard({ post, thumb }: { post: WorldPostSummary; thumb: number }) {
  return (
    // 바탕을 흰색으로 채워 둬야 전환 중에 카드가 떠올라도 뒤가 비쳐 보이지 않는다.
    <Link href={`/world/${post.id}`} className="group block bg-paper">
      <div className="overflow-hidden bg-wash">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={worldImageUrl(thumb, 480)}
          alt=""
          loading="lazy"
          className="h-auto w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
      <div className="mt-2 px-0.5">
        <Title post={post} />
        <Tags post={post} />
        <Meta post={post} />
      </div>
    </Link>
  );
}

/** 이미지가 없는 글: 글만 담은 상자 */
function NoteCard({ post }: { post: WorldPostSummary }) {
  return (
    <Link href={`/world/${post.id}`} className="box-soft box-soft-hover block bg-paper p-4">
      <Title post={post} />
      {post.excerpt && <p className="mt-2 line-clamp-6 text-[13px] leading-relaxed whitespace-pre-line text-ink-soft"><EmojiText text={post.excerpt} /></p>}
      <Tags post={post} />
      <Meta post={post} />
    </Link>
  );
}

function Chip({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={cx(
        "rounded-full border px-2.5 py-1 transition-colors",
        on ? "border-transparent bg-ink text-paper" : "border-transparent bg-wash hover:bg-line-soft",
      )}
    >
      {children}
    </Link>
  );
}
