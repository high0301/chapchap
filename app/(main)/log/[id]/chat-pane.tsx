"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { animate, stagger } from "animejs";
import { Button } from "@/app/components/button";
import { EmptyState } from "@/app/components/empty-state";
import { ExcerptBar, ExcerptImageDialog, nextRange, rangeBounds, type ExcerptRange } from "@/app/components/excerpt-image";
import { useReadOnly } from "@/app/components/read-only";
import type { LogDetail } from "@/lib/data";
import { dayKey, formatLogDate } from "@/lib/time";
import { playPageFlip } from "@/lib/sfx";
import type { CharacterImage, GalleryLogRef, Post } from "@/lib/types";
import { ExcerptPosts } from "./excerpt-posts";
import { PostItem } from "./post-item";
import { StandingStage } from "./standing-stage";

/** Room 이 받은 글 변경을 페인에 나눠 줄 때 쓰는 구독 함수. force: 내가 방금 쓴 글 → 맨 아래로 내린다 */
export type PostListener = (incoming: Post[], force: boolean) => void;
export type Subscribe = (fn: PostListener) => () => void;

type Props = {
  log: LogDetail;
  me: { id: number };
  /** 이 페인이 보여 주는 채팅 페이지 (null = 메인) */
  pageId: number | null;
  /** 서버에서 미리 받아 온 첫 화면 글. 없으면 마운트할 때 불러온다. */
  initial: { posts: Post[]; hasMore: boolean } | null;
  /** initial 을 받아 썼다고 알린다 (다음에 메인을 다시 열 때는 새로 받도록) */
  onSeedUsed: () => void;
  subscribe: Subscribe;
  /** 글이 바뀌었을 때 (수정·삭제·책갈피) Room 전체에 반영 */
  onChanged: (posts: Post[]) => void;
  onBookmark: (post: Post) => void;
  imagesOf: Map<number, CharacterImage[]>;
  /** 페인 위쪽 탭 줄 */
  tabs: ReactNode;
  /** 화면을 나눠 볼 때, 글쓰기 칸이 이 페인을 가리키는지 */
  active: boolean;
  split: boolean;
  onActivate: () => void;
  excerpting: boolean;
  onStopExcerpt: () => void;
  /** 책갈피에서 이 글로 이동해 달라는 요청 (n 이 바뀔 때마다 한 번) */
  jump: { postId: number; n: number } | null;
  onJumpDone: () => void;
  /** 배포용: 모바일에서 스탠딩을 작게 글 앞에 띄운다 (머리줄 버튼) */
  standingFront: boolean;
};

const NEAR_BOTTOM_PX = 160;
/** 발췌 이미지에 한 번에 담을 수 있는 글 수 (글이 길어 너무 길면 이미지를 만들다 실패한다) */
const EXCERPT_MAX = 40;

export function mergePosts(current: Post[], changes: Post[]) {
  const map = new Map(current.map((p) => [p.id, p]));
  for (const p of changes) {
    const prev = map.get(p.id);
    if (prev && prev.rev >= p.rev) continue; // 이미 더 최신 버전을 갖고 있음
    if (p.deleted) map.delete(p.id);
    else map.set(p.id, p);
  }
  return [...map.values()].sort((a, b) => a.id - b.id);
}

const samePage = (a: number | null, b: number | null) => (a ?? 0) === (b ?? 0);

/**
 * 한 채팅 페이지의 글 목록. 글 불러오기·이전 글·스크롤·발췌는 페인마다 따로 돈다.
 * 실시간 변경은 Room 이 한 번 받아 subscribe 로 모든 페인에 나눠 주고, 페인은 자기 페이지 글만 받는다.
 */
export function ChatPane({
  log,
  me,
  pageId,
  initial,
  onSeedUsed,
  subscribe,
  onChanged,
  onBookmark,
  imagesOf,
  tabs,
  active,
  split,
  onActivate,
  excerpting,
  onStopExcerpt,
  jump,
  onJumpDone,
  standingFront,
}: Props) {
  const readOnly = useReadOnly();
  // 배포용: 로그에서 고른 말풍선 위치. 오른쪽으로 고른 캐릭터의 글만 오른쪽에 붙인다.
  const bubbleRight = useMemo(
    () => new Set(log.characters.filter((c) => c.bubbleSide === "right").map((c) => c.id)),
    [log.characters],
  );
  const isRight = useCallback((p: Post) => p.kind === "character" && bubbleRight.has(p.character?.id ?? 0), [bubbleRight]);
  const [loaded, setLoaded] = useState(initial !== null);
  const [loadError, setLoadError] = useState(false);
  const [posts, setPosts] = useState(initial?.posts ?? []);
  const [hasMore, setHasMore] = useState(initial?.hasMore ?? false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [unseen, setUnseen] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const knownIds = useRef(new Set((initial?.posts ?? []).map((p) => p.id)));
  const animateIds = useRef(new Set<number>());
  const stickToBottom = useRef(true);
  const forceScroll = useRef(false);
  const instantBottom = useRef(false);
  const prependAnchor = useRef<number | null>(null);
  // 첫 목록을 불러오는 동안 들어온 변경은 모아 뒀다가 목록과 합친다.
  const buffer = useRef<Post[] | null>(initial ? null : []);

  // 아직 불러오지 않은(위쪽) 구간의 글이 수정/삭제되면 여기에 모아뒀다가 그 구간을 불러올 때 반영한다.
  const floorId = useRef(initial?.hasMore && initial.posts.length ? initial.posts[0].id : 0);
  const unloadedChanges = useRef(new Map<number, Post>());

  // ---------- 발췌 ----------

  // 고르는 사이 이전 글을 더 불러와도 범위가 밀리지 않게 id 로 두고, 그릴 때 순서로 바꾼다.
  const [range, setRange] = useState<ExcerptRange | null>(null);
  const [making, setMaking] = useState(false);
  // 발췌 모드가 켜지거나 꺼질 때 고르던 범위를 비운다.
  const [prevExcerpting, setPrevExcerpting] = useState(excerpting);
  if (prevExcerpting !== excerpting) {
    setPrevExcerpting(excerpting);
    setRange(null);
    setMaking(false);
  }
  const indexOf = (id: number | null) => (id === null ? null : posts.findIndex((p) => p.id === id));
  const startIndex = indexOf(range?.start ?? null);
  const bounds =
    excerpting && range && startIndex !== null && startIndex >= 0
      ? rangeBounds({ start: startIndex, end: range.end === null ? null : indexOf(range.end) })
      : null;
  const excerptCount = bounds ? bounds[1] - bounds[0] + 1 : 0;

  // 발췌 모드는 Esc 로 끈다 (이미지 창이 떠 있으면 창이 먼저 닫힌다).
  useEffect(() => {
    if (!excerpting || making) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onStopExcerpt();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [excerpting, making, onStopExcerpt]);

  // ---------- 상태 반영 ----------

  const receive = useCallback<PostListener>(
    (incoming, force) => {
      const mine = incoming.filter((p) => samePage(p.pageId, pageId));
      if (mine.length === 0) return;
      if (buffer.current) {
        buffer.current.push(...mine);
        return;
      }
      const changes: Post[] = [];
      for (const p of mine) {
        if (p.id < floorId.current) {
          const prev = unloadedChanges.current.get(p.id);
          if (!prev || prev.rev < p.rev) unloadedChanges.current.set(p.id, p);
        } else {
          changes.push(p);
        }
      }
      let added = 0;
      for (const p of changes) {
        if (!p.deleted && !knownIds.current.has(p.id)) {
          knownIds.current.add(p.id);
          animateIds.current.add(p.id);
          added++;
        }
      }
      if (force) forceScroll.current = true;
      setPosts((cur) => mergePosts(cur, changes));
      if (added && !stickToBottom.current && !forceScroll.current) setUnseen((n) => n + added);
    },
    [pageId],
  );

  // 서버에서 받은 첫 화면은 한 번만 쓴다. (처음 렌더 때 받은 값만 보면 되므로 마운트 때 한 번)
  const usedSeed = useRef(initial !== null);
  useEffect(() => {
    if (usedSeed.current) onSeedUsed();
  }, [onSeedUsed]);

  // 구독을 먼저 걸고 첫 목록을 받는다. 그 사이 들어온 변경은 buffer 에 모였다가 합쳐진다.
  useEffect(() => {
    const off = subscribe(receive);
    if (!buffer.current) return off;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/logs/${log.id}/posts?page=${pageId ?? 0}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data: { posts: Post[]; hasMore: boolean } = await res.json();
        if (cancelled) return;
        const buffered = buffer.current ?? [];
        buffer.current = null;
        floorId.current = data.hasMore && data.posts.length ? data.posts[0].id : 0;
        data.posts.forEach((p) => knownIds.current.add(p.id));
        const later: Post[] = [];
        for (const p of buffered) {
          if (p.id >= floorId.current) {
            later.push(p);
            if (!p.deleted) knownIds.current.add(p.id);
          } else unloadedChanges.current.set(p.id, p);
        }
        instantBottom.current = true;
        setPosts(mergePosts(data.posts, later));
        setHasMore(data.hasMore);
        setLoaded(true);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
      off();
    };
  }, [subscribe, receive, log.id, pageId]);

  // ---------- 스크롤 / 등장 모션 ----------

  const scrollToBottom = useCallback((smooth: boolean) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setUnseen(0);
  }, []);

  // 들어오면 언제나 맨 아래(가장 최근 글)부터 보여 준다.
  useLayoutEffect(() => {
    scrollToBottom(false);
  }, [scrollToBottom]);

  // 프로필 사진·주사위·글꼴이 늦게 들어와 글 높이가 늘어나도, 맨 아래를 보고 있었다면 맨 아래에 붙여 둔다.
  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    const ro = new ResizeObserver(() => {
      if (stickToBottom.current && prependAnchor.current === null) el.scrollTop = el.scrollHeight;
    });
    ro.observe(content);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    // 첫 목록을 늦게 받았으면 모션 없이 맨 아래로
    if (instantBottom.current) {
      instantBottom.current = false;
      scrollToBottom(false);
      return;
    }

    // 이전 글을 위에 붙였으면 보던 위치를 유지
    if (prependAnchor.current !== null) {
      el.scrollTop += el.scrollHeight - prependAnchor.current;
      prependAnchor.current = null;
      return;
    }

    const ids = [...animateIds.current];
    animateIds.current.clear();
    const nodes = ids
      .map((id) => el.querySelector<HTMLElement>(`[data-post-id="${id}"]`))
      .filter((n): n is HTMLElement => n !== null);
    if (nodes.length) {
      animate(nodes, {
        opacity: [0, 1],
        translateY: [16, 0],
        filter: ["blur(3px)", "blur(0px)"],
        duration: 650,
        ease: "outCubic",
        onComplete: (a) => a.revert(),
      });
      // 새 글의 주사위는 하나씩 굴러 들어오며 멈춘다.
      const dice = nodes.flatMap((n) => [...n.querySelectorAll<HTMLElement>("[data-die]")]);
      if (dice.length) {
        animate(dice, {
          opacity: [0, 1],
          rotate: [-180, 0],
          scale: [0.4, 1],
          delay: stagger(70, { start: 180 }),
          duration: 520,
          ease: "outBack(1.4)",
          onComplete: (a) => a.revert(),
        });
      }
    }

    if (forceScroll.current || (nodes.length && stickToBottom.current)) {
      forceScroll.current = false;
      scrollToBottom(true);
    }
  }, [posts, scrollToBottom]);

  const onScroll = () => {
    const el = scrollRef.current!;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    stickToBottom.current = near;
    if (near && unseen) setUnseen(0);
  };

  // ---------- 이전 글 ----------

  /** 이전 글을 한 페이지 불러온다. untilId 를 주면 그 글이 들어올 때까지 이어서 불러온다. */
  const loadOlder = async (untilId?: number) => {
    if (loadingOlder || posts.length === 0) return false;
    setLoadingOlder(true);
    try {
      let before = posts[0].id;
      let more: boolean = hasMore;
      const got: Post[] = [];
      do {
        const res = await fetch(`/api/logs/${log.id}/posts?page=${pageId ?? 0}&before=${before}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data: { posts: Post[]; hasMore: boolean } = await res.json();
        got.push(...data.posts);
        more = data.hasMore;
        if (data.posts.length === 0) break;
        before = data.posts[0].id;
      } while (untilId !== undefined && more && before > untilId);
      got.forEach((p) => knownIds.current.add(p.id));
      floorId.current = more && got.length ? before : 0;
      const pending = [...unloadedChanges.current.values()].filter((p) => p.id >= floorId.current);
      pending.forEach((p) => unloadedChanges.current.delete(p.id));
      prependAnchor.current = scrollRef.current?.scrollHeight ?? null;
      setPosts((cur) => mergePosts(mergePosts(cur, got), pending));
      setHasMore(more);
      return true;
    } catch {
      alert("이전 글을 불러오지 못했습니다.");
      return false;
    } finally {
      setLoadingOlder(false);
    }
  };
  const loadOlderRef = useRef(loadOlder);
  useEffect(() => {
    loadOlderRef.current = loadOlder;
  });

  // ---------- 맨 위로 / 맨 아래로 ----------

  const [toTop, setToTop] = useState(0);

  /** 아직 불러오지 않은 이전 글이 있으면 전부 불러온 뒤 첫 글까지 올라간다. */
  const scrollToTop = async () => {
    if (hasMore && !(await loadOlder(0))) return;
    setToTop((n) => n + 1);
  };

  // 이전 글을 붙인 뒤(위치 보정이 끝난 다음) 올라간다.
  useEffect(() => {
    if (toTop) scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [toTop]);

  // ---------- 책갈피로 이동 ----------

  const [jumpTarget, setJumpTarget] = useState<{ id: number } | null>(null);
  const handledJump = useRef(0);
  const firstId = posts[0]?.id;

  // 목록을 받은 뒤에 처리한다. 아직 불러오지 않은 위쪽 글이면 그 글까지 불러오고 간다.
  useEffect(() => {
    if (!jump || !loaded || jump.n === handledJump.current) return;
    handledJump.current = jump.n;
    onJumpDone();
    void (async () => {
      if (firstId !== undefined && jump.postId < firstId && hasMore) {
        if (!(await loadOlderRef.current(jump.postId))) return;
      }
      setJumpTarget({ id: jump.postId });
    })();
  }, [jump, loaded, firstId, hasMore, onJumpDone]);

  // 이전 글을 붙인 뒤(위치 보정이 끝난 다음) 부드럽게 스크롤하고 잠깐 강조한다.
  // 이동할 때마다 새 객체를 넣으므로 같은 글로 다시 가도 이 effect 가 다시 돈다.
  useEffect(() => {
    if (!jumpTarget) return;
    const node = scrollRef.current?.querySelector<HTMLElement>(`[data-post-id="${jumpTarget.id}"]`);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    animate(node, {
      backgroundColor: ["rgba(250,204,21,0.28)", "rgba(250,204,21,0)"],
      duration: 2200,
      delay: 350,
      ease: "inOutQuad",
      onComplete: (a) => a.revert(),
    });
  }, [jumpTarget]);

  // ---------- 렌더 ----------

  return (
    <section
      // 나눠 볼 때 누른 페인이 글쓰기 칸의 대상이 된다.
      onPointerDownCapture={onActivate}
      aria-label="채팅 페이지"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      {tabs}
      {/* 나눠 볼 때, 글쓰기 칸이 가리키는 페인 위에 가는 선을 긋는다 */}
      {split && active && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 bg-primary" />}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <StandingStage
          posts={posts}
          meId={me.id}
          characters={log.characters}
          scrollRef={scrollRef}
          front={standingFront}
        />
        <div ref={scrollRef} onScroll={onScroll} className="thin-scroll relative min-h-0 flex-1 overflow-y-auto">
          {/* 글 칸은 반투명 블러 막을 깔아, 뒤의 스탠딩이 비쳐도 글이 또렷하게 읽힌다. */}
          <div
            ref={contentRef}
            // 발췌 중에는 글을 눌러 범위를 고른다. 글 안의 버튼(책갈피·수정 등)은 눌리지 않게 막는다.
            onClickCapture={
              excerpting
                ? (e) => {
                    const article = (e.target as HTMLElement).closest<HTMLElement>("[data-post-id]");
                    if (!article) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setRange((r) => nextRange(r, Number(article.dataset.postId)));
                  }
                : undefined
            }
            // iOS Safari 는 click 핸들러(onclick)가 걸린 요소 안을 눌러야 click 을 보낸다.
            // React 는 onClick 에만 onclick 을 걸고 onClickCapture 에는 걸지 않으므로, 빈 onClick 을 함께 둔다.
            onClick={excerpting ? () => {} : undefined}
            className={`mx-auto min-h-full ${excerpting ? "cursor-crosshair select-none " : ""} max-w-[52rem] bg-paper/30 pr-5 pl-10 backdrop-blur-md md:px-10 ${
              // 글쓰기 칸이 없으면(방문자) 글 목록이 화면 맨 아래에 닿으므로 홈 표시줄 높이만큼 더 띄운다.
              readOnly ? "pb-[calc(2.5rem+env(safe-area-inset-bottom))]" : "pb-10"
            }`}
          >
            {log.prev && <ChainLink dir="prev" log={log.prev} />}
            {hasMore && (
              <div className="pt-6 text-center">
                <Button variant="subtle" size="sm" onClick={() => loadOlder()} disabled={loadingOlder}>
                  {loadingOlder ? "불러오는 중…" : "이전 글 더 보기"}
                </Button>
              </div>
            )}
            {!loaded ? (
              <EmptyState>{loadError ? "글을 불러오지 못했습니다. 새로고침해 주세요." : "불러오는 중…"}</EmptyState>
            ) : (
              posts.length === 0 && <EmptyState>{readOnly ? "아직 글이 없습니다." : "첫 글을 남겨 보세요."}</EmptyState>
            )}
            {posts.map((p, i) => {
              const showDay = i === 0 || dayKey(posts[i - 1].createdAt) !== dayKey(p.createdAt);
              return (
                <Fragment key={p.id}>
                  {showDay && <DayDivider iso={p.createdAt} />}
                  <PostItem
                    post={p}
                    mine={p.authorId === me.id}
                    logId={log.id}
                    onChanged={onChanged}
                    onBookmark={onBookmark}
                    images={imagesOf.get(p.character?.id ?? 0)}
                    selected={!!bounds && i >= bounds[0] && i <= bounds[1]}
                    right={isRight(p)}
                  />
                </Fragment>
              );
            })}
            {log.next && <ChainLink dir="next" log={log.next} />}
          </div>
        </div>
        <ScrollJumps onTop={scrollToTop} onBottom={() => scrollToBottom(true)} busy={loadingOlder} />

        {unseen > 0 && (
          <button
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 box-pop rounded-full bg-paper px-4 py-1.5 text-xs"
          >
            새 글 {unseen} ↓
          </button>
        )}
      </div>

      {excerpting && (
        <ExcerptBar
          range={range}
          count={excerptCount}
          max={EXCERPT_MAX}
          unit="개"
          onMake={() => setMaking(true)}
          onCancel={onStopExcerpt}
          // 글쓰기 칸을 가리지 않게 그 위에 띄운다
          className={readOnly ? undefined : "bottom-[170px]"}
        />
      )}
      {making && bounds && (
        <ExcerptImageDialog
          title={log.title ?? "무제"}
          subtitle={formatLogDate(log.logDate)}
          fileName={`log-${log.id}-${posts[bounds[0]].id}-${posts[bounds[1]].id}`}
          onClose={() => setMaking(false)}
        >
          <ExcerptPosts posts={posts.slice(bounds[0], bounds[1] + 1)} isRight={isRight} />
        </ExcerptImageDialog>
      )}
    </section>
  );
}

/**
 * 순서대로 이어진 앞 / 뒤 로그로 가는 줄. 글 목록의 맨 위와 맨 아래에 둔다.
 * 로그 목록이 최신을 왼쪽, 과거를 오른쪽에 두므로 이전 로그는 오른쪽(→), 다음 로그는 왼쪽(←)으로 가리킨다.
 */
function ChainLink({ dir, log }: { dir: "prev" | "next"; log: GalleryLogRef }) {
  const prev = dir === "prev";
  return (
    <Link
      href={`/log/${log.id}`}
      onClick={() => void playPageFlip()}
      className={`group flex items-center gap-2 rounded-xl bg-wash/70 px-4 py-3 text-[13px] text-muted transition-colors hover:bg-wash hover:text-ink ${
        prev ? "mt-4 justify-end" : "mt-8"
      }`}
    >
      {!prev && <span aria-hidden>←</span>}
      <span className="label-caps shrink-0 text-[10px]">{prev ? "이전 로그" : "다음 로그"}</span>
      <span className="shrink-0 tabular-nums">{formatLogDate(log.logDate)}</span>
      <span className="truncate font-medium text-ink">{log.title ?? "무제"}</span>
      {prev && <span aria-hidden>→</span>}
    </Link>
  );
}

/**
 * 맨 위로 / 맨 아래로 화살표.
 * 모바일은 글 칸이 좁아 오른쪽에 두면 본문을 가리므로 왼쪽 여백에 붙이고,
 * 넓은 화면에서는 오른쪽(스크롤바와 겹치지 않게 조금 띄운 자리)에 둔다.
 */
function ScrollJumps({ onTop, onBottom, busy }: { onTop: () => void; onBottom: () => void; busy: boolean }) {
  const cls =
    "flex size-8 items-center justify-center rounded-full bg-paper/85 text-muted shadow-md backdrop-blur-sm transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-40 md:size-9";
  return (
    <div className="absolute top-1/2 left-1 z-10 flex -translate-y-1/2 flex-col gap-1.5 md:right-6 md:left-auto">
      <button type="button" onClick={onTop} disabled={busy} title="맨 위로" aria-label="맨 위로" className={cls}>
        <Chevron up />
      </button>
      <button type="button" onClick={onBottom} title="맨 아래로" aria-label="맨 아래로" className={cls}>
        <Chevron />
      </button>
    </div>
  );
}

function Chevron({ up }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      {/* 끝에 가로줄을 둬서 '한 칸'이 아니라 '끝까지'임을 나타낸다 */}
      <path d={up ? "M3 3.5h10M4 11l4-4 4 4" : "M3 12.5h10M4 5l4 4 4-4"} />
    </svg>
  );
}

function DayDivider({ iso }: { iso: string }) {
  // 배포용: 선 없이 가운데 작은 알약
  return (
    <div className="flex justify-center pt-8 pb-3" role="separator">
      <span className="rounded-full bg-wash px-3 py-1 text-[11px] tracking-wider text-muted tabular-nums">{dayKey(iso)}</span>
    </div>
  );
}
