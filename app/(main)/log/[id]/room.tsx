"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { animate, stagger } from "animejs";
import { ArrowLeft, Download, Pencil } from "lucide-react";
import { Button } from "@/app/components/button";
import { EmptyState } from "@/app/components/empty-state";
import { ExcerptBar, ExcerptGlyph, ExcerptImageDialog, nextRange, rangeBounds, type ExcerptRange } from "@/app/components/excerpt-image";
import { ExportButton } from "@/app/components/export/export-button";
import { useReadOnly } from "@/app/components/read-only";
import { LockMark } from "@/app/components/secret";
import { StatusDot } from "@/app/components/status-dot";
import type { LogDetail } from "@/lib/data";
import { dayKey, formatLogDate } from "@/lib/time";
import { playPageFlip } from "@/lib/sfx";
import type { ComposerCharacter, GalleryLogRef, GalleryThumb, LogLinkedItem, Post } from "@/lib/types";
import { BookmarkGlyph, BookmarkPanel } from "./bookmark-panel";
import { Composer } from "./composer";
import type { SendKeys } from "@/lib/send-key";
import { ExcerptPosts } from "./excerpt-posts";
import { GalleryStack } from "./gallery-stack";
import { LinkedItems } from "./linked-items";
import { PostItem } from "./post-item";
import { StandingStage } from "./standing-stage";
import { ActiveSpace } from "@/app/(main)/nav-links";

type Conn = "connecting" | "live" | "offline";

type Props = {
  log: LogDetail;
  me: { id: number };
  myCharacters: ComposerCharacter[];
  initialPosts: Post[];
  initialRev: number;
  initialHasMore: boolean;
  /** 책갈피가 꽂힌 글 전부 (아직 불러오지 않은 구간 포함) */
  initialBookmarks: Post[];
  /** 이 로그에 이어진 갤러리 이미지 */
  gallery: GalleryThumb[];
  /** 이 로그를 고른 문서·아카이브 글 */
  linked: LogLinkedItem[];
  /** 갤러리 메뉴로 넘어갈 수 있는지 (갤러리를 열어 두지 않은 방문자는 false) */
  canViewGallery: boolean;
  /** 내 전송 키 설정 (PC / 모바일) */
  sendKeys: SendKeys;
};

const NEAR_BOTTOM_PX = 160;
/** 발췌 이미지에 한 번에 담을 수 있는 글 수 (글이 길어 너무 길면 이미지를 만들다 실패한다) */
const EXCERPT_MAX = 40;

function mergePosts(current: Post[], changes: Post[]) {
  const map = new Map(current.map((p) => [p.id, p]));
  for (const p of changes) {
    const prev = map.get(p.id);
    if (prev && prev.rev >= p.rev) continue; // 이미 더 최신 버전을 갖고 있음
    if (p.deleted) map.delete(p.id);
    else map.set(p.id, p);
  }
  return [...map.values()].sort((a, b) => a.id - b.id);
}

export function Room({
  log,
  me,
  myCharacters,
  initialPosts,
  initialRev,
  initialHasMore,
  initialBookmarks,
  gallery,
  linked,
  canViewGallery,
  sendKeys,
}: Props) {
  // 방문자: 읽기와 메모 이모지 반응만 된다. 글쓰기 칸·수정·책갈피 꽂기 등은 숨긴다.
  const readOnly = useReadOnly();
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [conn, setConn] = useState<Conn>("connecting");
  const [unseen, setUnseen] = useState(0);
  const [bookmarks, setBookmarks] = useState(() => new Map(initialBookmarks.map((p) => [p.id, p])));
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeBookmark, setActiveBookmark] = useState<number | null>(null);
  // 내 글을 고칠 때 표정을 다시 고를 수 있도록, 내 캐릭터별 표정 이미지.
  const imagesOf = useMemo(() => new Map(myCharacters.map((c) => [c.id, c.images])), [myCharacters]);
  // 배포용: 로그에서 고른 말풍선 위치. 오른쪽으로 고른 캐릭터의 글만 오른쪽에 붙인다.
  const bubbleRight = useMemo(
    () => new Set(log.characters.filter((c) => c.bubbleSide === "right").map((c) => c.id)),
    [log.characters],
  );
  const isRight = useCallback((p: Post) => p.kind === "character" && bubbleRight.has(p.character?.id ?? 0), [bubbleRight]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // 발췌: 범위를 고르는 중인지, 고른 범위(글 id), 이미지 창을 띄웠는지.
  // 고르는 사이 이전 글을 더 불러와도 범위가 밀리지 않게 id 로 두고, 그릴 때 순서로 바꾼다.
  const [excerpting, setExcerpting] = useState(false);
  // 배포용: 모바일은 글 칸이 화면을 다 덮어 뒤의 스탠딩이 가려진다. 켜면 스탠딩을 작게 글 앞에 띄운다.
  const [standingFront, setStandingFront] = useState(false);
  const hasStanding = posts.some((p) => p.standingImageId);
  const [range, setRange] = useState<ExcerptRange | null>(null);
  const [making, setMaking] = useState(false);
  const indexOf = (id: number | null) => (id === null ? null : posts.findIndex((p) => p.id === id));
  const startIndex = indexOf(range?.start ?? null);
  const bounds =
    range && startIndex !== null && startIndex >= 0
      ? rangeBounds({ start: startIndex, end: range.end === null ? null : indexOf(range.end) })
      : null;
  const excerptCount = bounds ? bounds[1] - bounds[0] + 1 : 0;
  function stopExcerpt() {
    setExcerpting(false);
    setRange(null);
    setMaking(false);
  }
  // 발췌 모드는 Esc 로 끈다 (이미지 창이 떠 있으면 창이 먼저 닫힌다).
  useEffect(() => {
    if (!excerpting || making) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopExcerpt();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [excerpting, making]);
  const revRef = useRef(initialRev);
  const knownIds = useRef(new Set(initialPosts.map((p) => p.id)));
  const animateIds = useRef(new Set<number>());
  const stickToBottom = useRef(true);
  const forceScroll = useRef(false);
  const prependAnchor = useRef<number | null>(null);

  // ---------- 상태 반영 ----------

  // 아직 불러오지 않은(위쪽) 구간의 글이 수정/삭제되면 여기에 모아뒀다가 그 구간을 불러올 때 반영한다.
  const floorId = useRef(initialHasMore && initialPosts.length ? initialPosts[0].id : 0);
  const unloadedChanges = useRef(new Map<number, Post>());

  const apply = useCallback((incoming: Post[]) => {
    if (incoming.length === 0) return;
    const changes: Post[] = [];
    for (const p of incoming) {
      revRef.current = Math.max(revRef.current, p.rev);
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
    setPosts((cur) => mergePosts(cur, changes));
    // 책갈피 목록은 불러온 구간과 상관없이 로그 전체를 따라간다.
    setBookmarks((cur) => {
      const next = new Map(cur);
      for (const p of incoming) {
        const prev = next.get(p.id);
        if (prev && prev.rev >= p.rev) continue;
        if (p.deleted || !p.bookmark) next.delete(p.id);
        else next.set(p.id, p);
      }
      return next;
    });
    if (added && !stickToBottom.current && !forceScroll.current) setUnseen((n) => n + added);
  }, []);

  // ---------- 재동기화: 마지막으로 본 rev 이후 변경분을 가져온다 ----------

  const syncing = useRef(false);
  const syncAgain = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const syncRef = useRef<() => Promise<void>>(async () => {});
  const router = useRouter();

  const sync = useCallback(async () => {
    if (syncing.current) {
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    clearTimeout(retryTimer.current);
    try {
      do {
        syncAgain.current = false;
        const res = await fetch(`/api/logs/${log.id}/posts?since=${revRef.current}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/");
          return;
        }
        if (!res.ok) throw new Error(`sync ${res.status}`);
        const data: { posts: Post[] } = await res.json();
        apply(data.posts);
      } while (syncAgain.current);
    } catch {
      retryTimer.current = setTimeout(() => void syncRef.current(), 3000);
    } finally {
      syncing.current = false;
    }
  }, [apply, log.id, router]);

  useEffect(() => {
    syncRef.current = sync;
  }, [sync]);

  // ---------- 실시간 연결 (SSE) ----------

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      es = new EventSource(`/api/logs/${log.id}/stream`);
      // 연결(재연결 포함)될 때마다 그 사이 놓친 글을 받는다.
      es.addEventListener("ready", () => {
        setConn("live");
        void sync();
      });
      es.addEventListener("change", (e) => {
        const { rev } = JSON.parse((e as MessageEvent).data) as { rev: number };
        if (rev > revRef.current) void sync();
      });
      es.addEventListener("resync", () => void sync());
      es.onerror = () => {
        if (!es) return;
        if (es.readyState === EventSource.CLOSED) {
          // 서버가 거절(401 등)하면 브라우저가 재시도를 멈추므로 직접 다시 붙는다.
          setConn("offline");
          es.close();
          reconnectTimer = setTimeout(() => {
            void sync();
            connect();
          }, 3000);
        } else {
          setConn("connecting");
        }
      };
    };
    connect();

    // 모바일에서 백그라운드에 있다 돌아오면 연결이 끊겨 있을 수 있다.
    const onWake = () => {
      if (document.visibilityState !== "visible") return;
      void sync();
      if (!es || es.readyState === EventSource.CLOSED) {
        clearTimeout(reconnectTimer);
        connect();
      }
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onWake);

    // 안전망: SSE 가 조용히 끊겨도 30초 안에는 반드시 따라잡는다. (변경 없으면 빈 응답)
    const safetyPoll = setInterval(() => {
      if (document.visibilityState === "visible") void sync();
    }, 30_000);

    return () => {
      disposed = true;
      clearInterval(safetyPoll);
      es?.close();
      clearTimeout(reconnectTimer);
      clearTimeout(retryTimer.current);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [log.id, sync]);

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
        const res = await fetch(`/api/logs/${log.id}/posts?before=${before}`, { cache: "no-store" });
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

  // ---------- 책갈피 ----------

  const [jumpTarget, setJumpTarget] = useState<{ id: number } | null>(null);

  const onBookmark = useCallback(
    async (post: Post) => {
      if (!post.bookmark) {
        if (readOnly) return; // 방문자는 책갈피를 꽂지 못한다 (버튼도 보이지 않는다)
        const res = await fetch(`/api/logs/${log.id}/posts/${post.id}/bookmark`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.error ?? "책갈피를 꽂지 못했습니다.");
          return;
        }
        apply([data.post]);
      }
      setActiveBookmark(post.id);
      setPanelOpen(true);
    },
    [apply, log.id, readOnly],
  );

  const jumpTo = async (postId: number) => {
    setActiveBookmark(postId);
    // 좁은 화면에선 목록이 글을 가리므로 닫고 이동한다.
    if (window.matchMedia("(max-width: 639px)").matches) setPanelOpen(false);
    if (posts.length && postId < posts[0].id && hasMore) {
      if (!(await loadOlder(postId))) return;
    }
    setJumpTarget({ id: postId });
  };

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

  const closePanel = useCallback(() => setPanelOpen(false), []);
  const bookmarkList = [...bookmarks.values()].sort((a, b) => a.id - b.id);

  // ---------- 렌더 ----------

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 사이드바가 이 로그의 게시판을 고른 것으로 보이게 */}
      <ActiveSpace id={log.spaceId} />
      {/* 배포용: 머리줄은 본문 위에 떠 있는 둥근 막대. 동작은 둥근 아이콘 버튼으로 */}
      <header className="box-soft mx-3 mt-3 flex h-14 shrink-0 items-center gap-2.5 rounded-xl bg-paper/90 pr-2 pl-2 backdrop-blur-md md:mx-6 md:mt-4 md:gap-3 md:pr-3">
        <Link href={`/log?s=${log.spaceId}`} className={HEADER_ICON} aria-label="로그 목록" title="로그 목록">
          <ArrowLeft aria-hidden className="size-4" />
        </Link>
        <div className="min-w-0 shrink">
          <h1 className="truncate text-[15px] leading-tight font-semibold">
            {log.secret && <LockMark className="mr-1.5 text-muted" />}
            {log.title ?? "무제"}
          </h1>
          <p className="mt-0.5 text-[11px] leading-none whitespace-nowrap text-muted tabular-nums">{formatLogDate(log.logDate)}</p>
        </div>
        {/* 제목 옆 갤러리 더미. 펼쳐도 헤더 너비의 40% 안에서만 보인다. */}
        <GalleryStack logId={log.id} images={gallery} showGalleryLink={canViewGallery} />
        <span className="flex-1" />
        <ConnBadge conn={conn} />
        {hasStanding && (
          <button
            onClick={() => setStandingFront((v) => !v)}
            aria-pressed={standingFront}
            aria-label={standingFront ? "스탠딩 숨기기" : "스탠딩 보기"}
            title={standingFront ? "스탠딩 숨기기" : "스탠딩 보기"}
            // 켜져 있으면 칠해서 눌린 상태로 보인다
            className={`${HEADER_ICON} md:hidden ${standingFront ? "bg-ink text-paper! hover:bg-ink" : ""}`}
          >
            {/* 아이콘: Md Tanvirul Haque - Flaticon (README 의 무료 리소스 참고). 마스크로 써서 글자 색을 따른다. */}
            <span
              aria-hidden
              // 그림이 칸을 꽉 채워서, 여백이 있는 다른 아이콘(size-4)과 눈으로 같은 크기가 되도록 조금 작게
              className="size-3.5 bg-current"
              style={{ mask: "url(/icons/standing.png) center / contain no-repeat", WebkitMask: "url(/icons/standing.png) center / contain no-repeat" }}
            />
          </button>
        )}
        <LinkedItems items={linked} />
        <button
          onClick={() => setPanelOpen((o) => !o)}
          aria-expanded={panelOpen}
          aria-label={`책갈피 목록 (${bookmarks.size})`}
          title="책갈피"
          className={`${HEADER_ICON} w-auto gap-1 px-2.5 text-[11px] tabular-nums ${panelOpen ? "bg-primary text-primary-foreground hover:bg-primary" : ""}`}
        >
          <BookmarkGlyph filled={bookmarks.size > 0} />
          {bookmarks.size}
        </button>
        <button
          onClick={() => (excerpting ? stopExcerpt() : setExcerpting(true))}
          aria-pressed={excerpting}
          aria-label="발췌"
          title="발췌"
          className={`flex items-center hover:text-ink ${excerpting ? "text-ink" : "text-muted"}`}
        >
          <ExcerptGlyph />
        </button>
        {!readOnly && (
          <>
            <ExportButton ids={[log.id]} className={HEADER_ICON}>
              <Download aria-hidden className="size-4" />
              <span className="sr-only">PDF로 내보내기</span>
            </ExportButton>
            <Link href={`/log/${log.id}/edit`} className={HEADER_ICON} aria-label="로그 수정" title="로그 수정">
              <Pencil aria-hidden className="size-4" />
            </Link>
          </>
        )}
      </header>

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
            {posts.length === 0 && (
              <EmptyState>{readOnly ? "아직 글이 없습니다." : "첫 글을 남겨 보세요."}</EmptyState>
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
                    onChanged={apply}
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
      </div>

      {unseen > 0 && (
        <button
          onClick={() => scrollToBottom(true)}
          className={`absolute left-1/2 ${readOnly ? "bottom-6" : "bottom-[150px]"} z-10 -translate-x-1/2 box-pop rounded-full bg-paper px-4 py-1.5 text-xs`}
        >
          새 글 {unseen} ↓
        </button>
      )}

      {/* 방문자에게는 글쓰기 칸을 통째로 빼서, 글 목록이 화면 아래까지 이어진다. */}
      {!readOnly && (
        <Composer
          logId={log.id}
          characters={myCharacters}
          sendKeys={sendKeys}
          onPosted={(post) => {
            forceScroll.current = true;
            apply([post]);
          }}
        />
      )}

      {excerpting && (
        <ExcerptBar
          range={range}
          count={excerptCount}
          max={EXCERPT_MAX}
          unit="개"
          onMake={() => setMaking(true)}
          onCancel={stopExcerpt}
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

      {panelOpen && (
        <BookmarkPanel
          logId={log.id}
          me={me}
          entries={bookmarkList}
          activeId={activeBookmark}
          onClose={closePanel}
          onJump={jumpTo}
          onChanged={apply}
        />
      )}
    </div>
  );
}

/** 머리줄의 둥근 아이콘 버튼 */
const HEADER_ICON =
  "flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink";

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

function ConnBadge({ conn }: { conn: Conn }) {
  const label = conn === "live" ? "실시간 연결됨" : conn === "connecting" ? "연결 중" : "연결 끊김 · 재시도 중";
  return (
    <span title={label} className="flex items-center gap-1.5">
      <StatusDot state={conn === "live" ? "on" : conn === "connecting" ? "pending" : "error"} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
