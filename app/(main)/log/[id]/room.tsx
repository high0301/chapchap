"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate } from "animejs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Columns2, Download, Link2, Pencil, X } from "lucide-react";
import { ExcerptGlyph } from "@/app/components/excerpt-image";
import { ExportButton } from "@/app/components/export/export-button";
import { useReadOnly } from "@/app/components/read-only";
import { LockMark } from "@/app/components/secret";
import { StatusDot } from "@/app/components/status-dot";
import type { LogDetail } from "@/lib/data";
import type { SendKeys } from "@/lib/send-key";
import { formatLogDate } from "@/lib/time";
import { EmptyState } from "@/app/components/empty-state";
import { MAIN_PAGE_NAME, SHARED_PAGE_NAME, type ComposerCharacter, type GalleryThumb, type LogLinkedItem, type LogPage, type Post } from "@/lib/types";
import { BookmarkGlyph, BookmarkPanel } from "./bookmark-panel";
import { ChatPane, type PostListener } from "./chat-pane";
import { Composer } from "./composer";
import { GalleryStack } from "./gallery-stack";
import { Handouts } from "./handouts";
import { ScriptMark } from "../script-mark";
import { LinksPanel } from "./links-panel";
import { LinkedItems } from "./linked-items";
import { PageTabs } from "./page-tabs";
import { HeaderPopupSlot, HeaderTools } from "./header-tools";
import { ActiveSpace } from "@/app/(main)/nav-links";

type Conn = "connecting" | "live" | "offline";

type Props = {
  log: LogDetail;
  me: { id: number };
  myCharacters: ComposerCharacter[];
  /** 메인 페이지의 첫 화면 글 */
  initialPosts: Post[];
  initialRev: number;
  initialHasMore: boolean;
  /** 책갈피가 꽂힌 글 전부 (모든 페이지, 아직 불러오지 않은 구간 포함) */
  initialBookmarks: Post[];
  /** 채팅 페이지(탭). 메인은 없다 */
  initialPages: LogPage[];
  /** 이 로그에 이어진 갤러리 이미지 */
  gallery: GalleryThumb[];
  /** 이 로그를 고른 문서·아카이브 글 */
  linked: LogLinkedItem[];
  /** 갤러리 메뉴로 넘어갈 수 있는지 (갤러리를 열어 두지 않은 방문자는 false) */
  canViewGallery: boolean;
  /** 내 전송 키 설정 (PC / 모바일) */
  sendKeys: SendKeys;
  /** 통합·개인 방식: 통합 대화를 이 글 id 까지 봤다 */
  sharedRead: number;
};

/** 통합 대화 창의 페인 번호 (책갈피 이동에 쓴다) */
const SHARED_PANE = -1;

/** 동시에 나눠 볼 수 있는 페이지 수 */
const MAX_PANES = 2;

export function Room({
  log,
  me,
  myCharacters,
  initialPosts,
  initialRev,
  initialHasMore,
  initialBookmarks,
  initialPages,
  gallery,
  linked,
  canViewGallery,
  sendKeys,
  sharedRead,
}: Props) {
  // 방문자: 읽기와 메모 이모지 반응만 된다. 글쓰기 칸·수정·책갈피 꽂기 등은 숨긴다.
  const readOnly = useReadOnly();
  const [conn, setConn] = useState<Conn>("connecting");
  const [bookmarks, setBookmarks] = useState(() => new Map(initialBookmarks.map((p) => [p.id, p])));
  const [panelOpen, setPanelOpen] = useState(false);
  // 링크 모아보기 (책갈피 목록과 같은 자리에 뜨므로 하나만 연다)
  const [linksOpen, setLinksOpen] = useState(false);
  const [activeBookmark, setActiveBookmark] = useState<number | null>(null);
  const [excerpting, setExcerpting] = useState(false);
  // 배포용: 모바일은 글 칸이 화면을 다 덮어 뒤의 스탠딩이 가려진다. 켜면 스탠딩을 작게 글 앞에 띄운다.
  // (글은 페인마다 따로 받으므로, 로그에 캐릭터가 있으면 버튼을 보인다)
  const [standingFront, setStandingFront] = useState(false);
  // 머리줄 버튼이 펼치는 팝업을 붙일 자리 (버튼 줄은 슬라이더라 그 안에 두면 잘린다)
  const [popupSlot, setPopupSlot] = useState<HTMLDivElement | null>(null);
  const hasStanding = log.characters.length > 0;
  // 내 글을 고칠 때 표정을 다시 고를 수 있도록, 내 캐릭터별 표정 이미지.
  const imagesOf = useMemo(() => new Map(myCharacters.map((c) => [c.id, c.images])), [myCharacters]);

  // ---------- 채팅 페이지 / 나눠 보기 ----------

  const [pages, setPages] = useState(initialPages);
  /** 페인마다 보고 있는 페이지 (null = 메인). 1개면 한 화면, 2개면 나눠 본다. */
  const [unifiedPanes, setPanes] = useState<(number | null)[]>([null]);

  // ---------- 통합·개인 방식 ----------
  // 참가자마다 개인 페이지를 좌우로 놓는다 (상대는 왼쪽, 나는 오른쪽). 통합 대화(메인)는 가운데 플로팅 창.
  const personal = log.mode === "personal";
  const columns = useMemo(
    () =>
      pages
        .filter((p) => p.ownerId !== null)
        .sort((a, b) => Number(a.ownerId === me.id) - Number(b.ownerId === me.id) || a.id - b.id),
    [pages, me.id],
  );
  // 통합 대화에서 상대가 마지막으로 쓴 글 / 아무나 마지막으로 쓴 글 / 내가 어디까지 봤는지
  const [latestOther, setLatestOther] = useState(() =>
    Math.max(0, ...initialPosts.filter((p) => p.authorId !== me.id).map((p) => p.id)),
  );
  const latestShared = useRef(Math.max(0, ...initialPosts.map((p) => p.id)));
  // 들어왔을 때 상대가 통합 대화에 새로 말을 걸어 두었으면 통합 창부터 연다. (개인 페이지가 없어도 연다)
  const [sharedOpen, setSharedOpen] = useState(
    () => personal && (columns.length === 0 || (!readOnly && latestOther > sharedRead)),
  );
  const [sharedSeen, setSharedSeen] = useState(() => (sharedOpen ? latestShared.current : sharedRead));
  const sharedOpenRef = useRef(sharedOpen);
  useEffect(() => {
    sharedOpenRef.current = sharedOpen;
  }, [sharedOpen]);

  /** 통합 대화를 이 글까지 봤다고 남긴다 (회원만) */
  const markShared = useCallback(
    (postId: number) => {
      setSharedSeen((s) => Math.max(s, postId));
      if (readOnly || !personal || postId <= 0) return;
      void fetch(`/api/logs/${log.id}/shared-read`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      }).catch(() => {});
    },
    [log.id, personal, readOnly],
  );
  // 처음부터 열려 있었으면 본 것으로 남긴다.
  useEffect(() => {
    if (sharedOpenRef.current) markShared(latestShared.current);
  }, [markShared]);

  const openShared = () => {
    setSharedOpen(true);
    markShared(latestShared.current);
  };
  const sharedUnread = personal && !sharedOpen && latestOther > sharedSeen;

  const panes = personal ? columns.map((p) => p.id) : unifiedPanes;
  /** 글쓰기 칸이 글을 올릴 페인 (통합·통합·개인 방식에선 발췌할 칸). 내 개인 대화창에서 시작한다. */
  const [activePane, setActivePane] = useState(() => (personal ? Math.max(0, columns.findIndex((p) => p.ownerId === me.id)) : 0));
  const active = Math.max(0, Math.min(activePane, panes.length - 1));
  // 서버에서 받아 온 메인 첫 화면. 처음 뜬 메인 페인이 한 번 쓰고 나면 비운다 (그다음부터는 페인이 직접 받는다).
  // 첫 화면에 메인을 띄우지 않으면(통합·개인 방식에서 통합 창이 닫힌 채 시작) 나중에 열 때 새로 받는다.
  const [seed, setSeed] = useState<{ posts: Post[]; hasMore: boolean } | null>(() =>
    personal && !sharedOpen ? null : { posts: initialPosts, hasMore: initialHasMore },
  );
  const takeSeed = useCallback(() => setSeed(null), []);

  const applyPages = useCallback((next: LogPage[]) => {
    setPages(next);
    // 지워진 페이지를 보던 페인은 메인으로 돌린다.
    setPanes((ps) => ps.map((p) => (p === null || next.some((x) => x.id === p) ? p : null)));
  }, []);

  const setPanePage = (i: number, pageId: number | null) => {
    setPanes((ps) => ps.map((p, j) => (j === i ? pageId : p)));
    setActivePane(i);
  };

  const openSplit = () => {
    // 오른쪽에는 아직 보고 있지 않은 첫 페이지를 띄운다 (없으면 같은 페이지)
    const other = [null, ...pages.map((p) => p.id)].find((id) => id !== panes[0]);
    setPanes([panes[0], other === undefined ? panes[0] : other]);
    setActivePane(1);
  };
  const closePane = (i: number) => {
    setPanes((ps) => ps.filter((_, j) => j !== i));
    setActivePane(0);
  };

  const pageName = (id: number | null) => (id === null ? MAIN_PAGE_NAME : (pages.find((p) => p.id === id)?.name ?? MAIN_PAGE_NAME));

  // ---------- 상태 반영: 받은 글을 책갈피와 모든 페인에 나눠 준다 ----------

  const revRef = useRef(initialRev);
  const listeners = useRef(new Set<PostListener>());
  const subscribe = useCallback((fn: PostListener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const deliver = useCallback((incoming: Post[], force: boolean) => {
    if (incoming.length === 0) return;
    let other = 0;
    for (const p of incoming) {
      revRef.current = Math.max(revRef.current, p.rev);
      if (p.pageId !== null || p.deleted) continue;
      latestShared.current = Math.max(latestShared.current, p.id);
      if (p.authorId !== me.id) other = Math.max(other, p.id);
    }
    if (other) setLatestOther((n) => Math.max(n, other));
    // 통합 창을 보고 있는 동안 올라온 글은 본 것으로 남긴다.
    if (sharedOpenRef.current && (other || incoming.some((p) => p.pageId === null))) markShared(latestShared.current);
    listeners.current.forEach((fn) => fn(incoming, force));
    // 책갈피 목록은 불러온 구간·페이지와 상관없이 로그 전체를 따라간다.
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
  }, [markShared, me.id]);
  const apply = useCallback((incoming: Post[]) => deliver(incoming, false), [deliver]);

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

  // 페이지 목록·핸드아웃은 바뀌었다는 신호가 오면 다시 받는다.
  const [handoutVersion, setHandoutVersion] = useState(0);
  const loadPages = useCallback(async () => {
    try {
      const res = await fetch(`/api/logs/${log.id}/pages`, { cache: "no-store" });
      if (res.ok) applyPages(((await res.json()) as { pages: LogPage[] }).pages);
    } catch {}
  }, [applyPages, log.id]);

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
      es.addEventListener("meta", (e) => {
        const { what } = JSON.parse((e as MessageEvent).data) as { what: string };
        if (what === "pages") void loadPages();
        else if (what === "handouts") setHandoutVersion((v) => v + 1);
      });
      es.addEventListener("resync", () => {
        void sync();
        void loadPages();
        // 끊긴 사이 공개된 핸드아웃도 놓치지 않게
        setHandoutVersion((v) => v + 1);
      });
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
  }, [log.id, sync, loadPages]);

  // ---------- 책갈피 ----------

  const [jump, setJump] = useState<{ pane: number; postId: number; n: number } | null>(null);
  const clearJump = useCallback(() => setJump(null), []);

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
      setLinksOpen(false);
      setPanelOpen(true);
    },
    [apply, log.id, readOnly],
  );

  /**
   * 책갈피·링크를 건 글로 간다. 그 글의 페이지를 보고 있는 페인이 없으면 지금 페인을 그 페이지로 바꾼다.
   * page: 글의 채팅 페이지 (책갈피 목록은 주지 않고 책갈피에서 찾는다)
   */
  const jumpTo = (postId: number, page: number | null = bookmarks.get(postId)?.pageId ?? null) => {
    setActiveBookmark(postId);
    // 좁은 화면에선 목록이 글을 가리므로 닫고 이동한다.
    if (window.matchMedia("(max-width: 639px)").matches) {
      setPanelOpen(false);
      setLinksOpen(false);
    }
    if (personal) {
      // 통합 대화의 글이면 통합 창을 열고, 개인 페이지 글이면 창을 닫고 그 칸에서 찾는다.
      const col = columns.findIndex((p) => p.id === page);
      if (page !== null && col < 0) return;
      if (page === null) openShared();
      else {
        setSharedOpen(false);
        setActivePane(col);
      }
      const pane = page === null ? SHARED_PANE : col;
      setJump((j) => ({ pane, postId, n: (j?.n ?? 0) + 1 }));
      return;
    }
    let pane = panes.findIndex((p) => (p ?? 0) === (page ?? 0));
    if (pane < 0) {
      pane = active;
      setPanes((ps) => ps.map((p, j) => (j === pane ? page : p)));
    }
    setActivePane(pane);
    setJump((j) => ({ pane, postId, n: (j?.n ?? 0) + 1 }));
  };

  const closePanel = useCallback(() => setPanelOpen(false), []);
  const closeLinks = useCallback(() => setLinksOpen(false), []);
  const stopExcerpt = useCallback(() => setExcerpting(false), []);
  const bookmarkList = [...bookmarks.values()].sort((a, b) => a.id - b.id);
  const split = panes.length > 1;
  // 글쓰기 칸이 글을 올릴 페이지
  // 통합·개인: 개인 대화창은 주인만 쓰므로, 창이 닫혀 있으면 내 개인 대화창 (참가자가 아니면 통합)
  const myColumn = columns.find((p) => p.ownerId === me.id);
  const targetPage = personal ? (sharedOpen ? null : (myColumn?.id ?? null)) : (panes[active] ?? null);
  const targetName = personal && targetPage === null ? SHARED_PAGE_NAME : pageName(targetPage);

  // ---------- 렌더 ----------

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 사이드바가 이 로그의 게시판을 고른 것으로 보이게 */}
      <ActiveSpace id={log.spaceId} />
      {/* 배포용: 머리줄은 본문 위에 떠 있는 둥근 막대. 동작은 둥근 아이콘 버튼으로.
          backdrop-blur 가 쌓임 맥락을 만들어, z 를 주지 않으면 머리줄에서 펼친 팝업(핸드아웃·이어진 글)이 뒤의 글 칸에 가린다. */}
      <header className="box-soft relative z-30 mx-3 mt-3 flex h-14 shrink-0 items-center gap-2.5 rounded-xl bg-paper/90 pr-2 pl-2 backdrop-blur-md md:mx-6 md:mt-4 md:gap-3 md:pr-3">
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
        {/* 스크립트가 올라간 로그 표시. 제목(h1)은 잘라 보이게 해 두어 말풍선이 잘리지 않게 바깥에 둔다 */}
        {log.script && (
          <ScriptMark
            script={log.script}
            placement="bottom"
            hint="[@키워드] 로 부릅니다. 사용법은 핸드아웃에 있습니다."
            className="text-muted hover:text-ink focus-visible:text-ink"
          />
        )}
        {/* 제목 옆 갤러리 더미. 펼쳐도 헤더 너비의 40% 안에서만 보인다. */}
        <GalleryStack logId={log.id} images={gallery} showGalleryLink={canViewGallery} />
        <ConnBadge conn={conn} />
        {/* 좁은 화면에서는 아이콘 버튼 줄을 좌우로 밀어 넘긴다 */}
        <HeaderPopupSlot value={popupSlot}>
        <HeaderTools>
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
        <Handouts logId={log.id} version={handoutVersion} />
        <button
          onClick={() => {
            setPanelOpen(false);
            setLinksOpen((o) => !o);
          }}
          aria-expanded={linksOpen}
          aria-label="링크 모아보기"
          title="링크 모아보기"
          className={`${HEADER_ICON} ${linksOpen ? "bg-primary text-primary-foreground hover:bg-primary" : ""}`}
        >
          <Link2 aria-hidden className="size-4" />
        </button>
        <button
          onClick={() => {
            setLinksOpen(false);
            setPanelOpen((o) => !o);
          }}
          aria-expanded={panelOpen}
          aria-label={`책갈피 목록 (${bookmarks.size})`}
          title="책갈피"
          className={`${HEADER_ICON} w-auto gap-1 px-2.5 text-[11px] tabular-nums ${panelOpen ? "bg-primary text-primary-foreground hover:bg-primary" : ""}`}
        >
          <BookmarkGlyph filled={bookmarks.size > 0} />
          {bookmarks.size}
        </button>
        <button
          onClick={() => setExcerpting((x) => !x)}
          aria-pressed={excerpting}
          aria-label="발췌"
          title="발췌"
          className={`${HEADER_ICON} ${excerpting ? "bg-primary text-primary-foreground hover:bg-primary" : ""}`}
        >
          <ExcerptGlyph />
        </button>
        {!readOnly && (
          <ExportButton ids={[log.id]} className={HEADER_ICON}>
            <Download aria-hidden className="size-4" />
            <span className="sr-only">PDF로 내보내기</span>
          </ExportButton>
        )}
        {!readOnly && (
          <Link href={`/log/${log.id}/edit`} className={HEADER_ICON} aria-label="로그 수정" title="로그 수정">
            <Pencil aria-hidden className="size-4" />
          </Link>
        )}
        </HeaderTools>
        </HeaderPopupSlot>
        <div ref={setPopupSlot} className="contents" />
      </header>

      {personal ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <ModeTabs sharedOpen={sharedOpen} unread={sharedUnread} onPersonal={() => setSharedOpen(false)} onShared={openShared} />
          {/* 개인 페이지: 넓은 화면은 좌우, 좁은 화면은 위아래 */}
          <div className={`flex min-h-0 flex-1 flex-col md:flex-row ${columns.length > 1 ? PANES_GAP : ""}`}>
            {columns.length === 0 ? (
              <div className="flex flex-1 items-center justify-center px-6">
                <EmptyState>로그에 캐릭터를 고르면 참가자마다 개인 페이지가 생깁니다.</EmptyState>
              </div>
            ) : (
              columns.map((page, i) => (
                <div
                  key={page.id}
                  className={`flex min-h-0 min-w-0 flex-1 ${columns.length > 1 ? PANE_CARD : ""}`}
                >
                  <ChatPane
                    log={log}
                    me={me}
                    pageId={page.id}
                    initial={null}
                    onSeedUsed={takeSeed}
                    subscribe={subscribe}
                    onChanged={apply}
                    onBookmark={onBookmark}
                    imagesOf={imagesOf}
                    // 가는 선은 글쓰기 칸이 가리키는 내 대화창에만
                    active={!sharedOpen && page.ownerId === me.id}
                    split={columns.length > 1}
                    onActivate={() => setActivePane(i)}
                    excerpting={excerpting && !sharedOpen && i === active}
                    onStopExcerpt={stopExcerpt}
                    jump={jump?.pane === i ? jump : null}
                    onJumpDone={clearJump}
                    standingFront={standingFront}
                    tabs={<ColumnLabel name={page.name} mine={page.ownerId === me.id} />}
                  />
                </div>
              ))
            )}
          </div>
          {sharedOpen && (
            <SharedOverlay onClose={() => setSharedOpen(false)} closable={!excerpting}>
              <ChatPane
                log={log}
                me={me}
                pageId={null}
                initial={seed}
                onSeedUsed={takeSeed}
                subscribe={subscribe}
                onChanged={apply}
                onBookmark={onBookmark}
                imagesOf={imagesOf}
                active
                split={false}
                onActivate={() => {}}
                excerpting={excerpting}
                onStopExcerpt={stopExcerpt}
                jump={jump?.pane === SHARED_PANE ? jump : null}
                onJumpDone={clearJump}
                standingFront={standingFront}
                tabs={
                  <div className="rule-b flex h-12 shrink-0 items-center justify-between pr-2 pl-4 [--rule-inset:1rem] md:pl-6 md:[--rule-inset:1.5rem]">
                    <span className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold">{SHARED_PAGE_NAME}</span>
                      <span className="text-[11px] text-muted">함께 나누는 대화</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSharedOpen(false)}
                      aria-label="통합 대화 닫기"
                      title="닫기"
                      className={HEADER_ICON}
                    >
                      <X aria-hidden className="size-4" />
                    </button>
                  </div>
                }
              />
            </SharedOverlay>
          )}
        </div>
      ) : (
      /* 나눠 보면 넓은 화면은 좌우, 좁은 화면은 위아래로 놓는다. */
      <div className={`flex min-h-0 flex-1 flex-col md:flex-row ${split ? PANES_GAP : ""}`}>
        {panes.map((pageId, i) => (
          <div
            key={`${i}:${pageId ?? 0}`}
            className={`flex min-h-0 min-w-0 flex-1 ${split ? PANE_CARD : ""}`}
          >
            <ChatPane
              log={log}
              me={me}
              pageId={pageId}
              initial={pageId === null ? seed : null}
              onSeedUsed={takeSeed}
              subscribe={subscribe}
              onChanged={apply}
              onBookmark={onBookmark}
              imagesOf={imagesOf}
              active={i === active}
              split={split}
              onActivate={() => setActivePane(i)}
              // 발췌는 글쓰기 칸이 가리키는 페인에서만 고른다.
              excerpting={excerpting && i === active}
              onStopExcerpt={stopExcerpt}
              jump={jump?.pane === i ? jump : null}
              onJumpDone={clearJump}
              standingFront={standingFront}
              tabs={
                <PageTabs
                  logId={log.id}
                  pages={pages}
                  value={pageId}
                  onChange={(id) => setPanePage(i, id)}
                  onPagesChanged={applyPages}
                  actions={
                    i === 0 && !split ? (
                      <button
                        type="button"
                        onClick={openSplit}
                        title="두 페이지 나란히 보기"
                        aria-label="두 페이지 나란히 보기"
                        className={PANE_ICON}
                      >
                        <Columns2 aria-hidden className="size-4" />
                      </button>
                    ) : split && panes.length === MAX_PANES ? (
                      <button
                        type="button"
                        onClick={() => closePane(i)}
                        title="이 페이지 닫기"
                        aria-label="이 페이지 닫기"
                        className={PANE_ICON}
                      >
                        <X aria-hidden className="size-4" />
                      </button>
                    ) : null
                  }
                />
              }
            />
          </div>
        ))}
      </div>

      )}

      {/* 방문자에게는 글쓰기 칸을 통째로 빼서, 글 목록이 화면 아래까지 이어진다. */}
      {!readOnly && (
        <Composer
          logId={log.id}
          characters={myCharacters}
          sendKeys={sendKeys}
          pageId={targetPage}
          pageLabel={personal || split || pages.length > 0 ? targetName : undefined}
          onPosted={(post) => deliver([post], true)}
        />
      )}

      {linksOpen && (
        <LinksPanel
          logId={log.id}
          pageName={pages.length > 0 ? (id) => (personal && id === null ? SHARED_PAGE_NAME : pageName(id)) : null}
          onClose={closeLinks}
          onJump={jumpTo}
        />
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

/** 페인 탭 줄의 작은 둥근 아이콘 버튼 (나란히 보기·닫기) */
const PANE_ICON =
  "flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink";
/** 배포용: 나눠 볼 때는 선 대신 페인마다 옅은 그림자 상자로 띄운다 */
const PANES_GAP = "gap-3 p-3 md:px-6";
const PANE_CARD = "box-soft overflow-hidden bg-paper";

/** 통합·개인 방식의 위쪽 탭: 개인(좌우 페이지) / 통합(가운데 창). 상대가 통합에 말을 걸었으면 점을 띄운다. */
function ModeTabs({
  sharedOpen,
  unread,
  onPersonal,
  onShared,
}: {
  sharedOpen: boolean;
  unread: boolean;
  onPersonal: () => void;
  onShared: () => void;
}) {
  // 배포용: 둘 중 하나를 고르는 seg 묶음. 고른 쪽은 흰 바탕이 떠오른다
  const tab = (on: boolean) =>
    `flex items-center gap-1.5 px-4 text-[13px] transition-colors ${on ? "bg-paper font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`;
  return (
    <div className="flex h-12 shrink-0 items-center justify-center">
      <div role="tablist" aria-label="화면" className="seg flex h-8">
      <button type="button" role="tab" aria-selected={!sharedOpen} onClick={onPersonal} className={tab(!sharedOpen)}>
        개인
      </button>
      <button type="button" role="tab" aria-selected={sharedOpen} onClick={onShared} className={tab(sharedOpen)}>
        {SHARED_PAGE_NAME}
        {unread && (
          <span className="relative flex size-1.5" aria-label="새 대화">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />
            <span className="relative inline-flex size-1.5 rounded-full bg-danger" />
          </span>
        )}
      </button>
      </div>
    </div>
  );
}

/** 개인 페이지 칸 위의 이름 줄 */
function ColumnLabel({ name, mine }: { name: string; mine: boolean }) {
  return (
    <div className="rule-b flex h-11 shrink-0 items-center gap-2 px-4 [--rule-inset:1rem] md:px-6 md:[--rule-inset:1.5rem]">
      <span className="truncate text-[13px] font-semibold">{name}</span>
      {mine && <span className="chip px-2 py-0.5 text-[10.5px] text-muted">나</span>}
    </div>
  );
}

/**
 * 통합 대화 창. 개인 페이지들 위 가운데에 떠서 뒤를 가린다.
 * 바깥(어두운 막)을 누르거나 Esc 로 닫힌다. 발췌 중에는 Esc 가 발췌를 먼저 끈다.
 */
function SharedOverlay({ children, onClose, closable }: { children: React.ReactNode; onClose: () => void; closable: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boxRef.current;
    const a = el ? animate(el, { opacity: [0, 1], translateY: [18, 0], scale: [0.985, 1], duration: 340, ease: "outCubic" }) : null;
    return () => {
      a?.revert();
    };
  }, []);
  useEffect(() => {
    if (!closable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closable, onClose]);
  return (
    <div className="absolute inset-x-0 top-12 bottom-0 z-30">
      <div aria-hidden className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={boxRef}
        role="dialog"
        aria-label={`${SHARED_PAGE_NAME} 대화`}
        className="box-pop absolute inset-x-2 top-3 bottom-3 flex flex-col overflow-hidden rounded-xl bg-paper md:inset-x-auto md:left-1/2 md:w-[min(56rem,calc(100%-4rem))] md:-translate-x-1/2"
      >
        {children}
      </div>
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
