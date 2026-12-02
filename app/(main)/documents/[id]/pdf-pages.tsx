"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { animate } from "animejs";
import { Document, Page, pdfjs, type DocumentProps, type PageProps } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { Button } from "@/app/components/button";
import { ReactionBar } from "@/app/components/reaction-bar";
import { useReadOnly } from "@/app/components/read-only";
import { playPageFlip } from "@/lib/sfx";
import type { DocumentAnnotations, DocumentMemo } from "@/lib/types";
import { Status } from "./pdf-viewer";
import {
  AnnoProvider,
  AnnotationPanel,
  EyeGlyph,
  ListGlyph,
  MemoGlyph,
  MemoPopover,
  PageOverlay,
  RibbonGlyph,
  anchorSelector,
  annotationRequest,
  groupMemos,
  type Draft,
  type MemoTarget,
} from "./pdf-annotations";

// 워커 경로는 react-pdf 컴포넌트를 쓰는 이 모듈에서 정해야 기본값에 덮이지 않는다.
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

// 한글 등 CJK 글꼴 인코딩과 표준 글꼴 (app/pdfjs/[...path]/route.ts)
const options = { cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/" };

// 화면 위아래로 이만큼 안에 들어온 쪽만 그린다. 멀어진 쪽은 지워서 큰 문서도 메모리를 덜 쓴다.
const NEAR_MARGIN = "1200px 0px";
// 넘겨보기에서 이보다 좁으면 한 쪽씩 본다. 책갈피·메모 목록도 이보다 좁으면 화면을 다 덮는다.
const SPREAD_MIN_WIDTH = 640;
// 넘겨보기 확대 단계. 1 은 화면 너비에 꽉 차는 크기.
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const FIT = ZOOMS.indexOf(1);
// 책갈피·메모 목록 너비 (pdf-annotations.tsx AnnotationPanel 의 sm:w-[22rem])
const PANEL_WIDTH = 352;

type Mode = "scroll" | "flip";

type Pdf = Parameters<NonNullable<DocumentProps["onLoadSuccess"]>>[0];
/** 찾은 말이 든 쪽과 그 쪽에서 찾은 개수 */
type Hit = { page: number; count: number };
/** 찾은 결과. index 는 지금 보고 있는 hits 의 자리 */
type SearchResult = { query: string; hits: Hit[]; index: number };

// 지금 찾는 말. 쪽마다 글자 레이어에서 찾은 부분을 칠한다.
const SearchPattern = createContext<RegExp | null>(null);

/** 띄어쓰기는 무시하고 대소문자 없이 찾는 패턴. PDF 는 글자 사이 띄어쓰기가 원문과 다르게 뽑히는 일이 많다. */
function searchPattern(query: string) {
  const chars = [...query.replace(/\s+/g, "")];
  if (!chars.length) return null;
  return new RegExp(chars.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"), "gi");
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 글자 레이어의 한 조각에서 찾은 부분을 <mark> 로 감싼다. 조각 경계에 걸친 부분은 칠하지 못한다. */
function markMatches(str: string, re: RegExp) {
  let out = "";
  let last = 0;
  for (const m of str.matchAll(re)) {
    out += escapeHtml(str.slice(last, m.index)) + `<mark class="bg-amber-300/60 text-transparent">${escapeHtml(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(str.slice(last));
}

/** 쪽 이동 요청. n 이 바뀔 때마다 한 번 움직인다. */
type Jump = { page: number; n: number };

type PageSize = { getViewport: (o: { scale: number }) => { width: number; height: number } };
const ratioOf = (page: PageSize) => {
  const v = page.getViewport({ scale: 1 }); // 회전까지 반영된 크기
  return v.height / v.width;
};

/**
 * 스크롤: 모든 쪽을 화면 너비에 맞춰 위에서 아래로 늘어놓되, 보이는 근처의 쪽만 그린다.
 * 넘겨보기: 책처럼 두 쪽씩(1쪽은 표지로 혼자) 화면 너비에 맞춰 보여 주고 버튼·방향키로 넘긴다. 확대/축소할 수 있다.
 * 어느 쪽이든 글자는 선택·복사할 수 있고, 쪽 번호를 적어 바로 가거나, 쪽에 책갈피를 꽂고 쪽 위 한 점에 메모를 달 수 있다.
 * 책갈피·메모는 문서를 보는 사람 모두가 함께 본다.
 */
export function PdfPages({ url, documentId, meId }: { url: string; documentId: number; meId: number }) {
  const [pages, setPages] = useState(0);
  const [boxWidth, setBoxWidth] = useState<number>();
  const [mode, setMode] = useState<Mode>("scroll");
  // 쪽마다 세로/가로 비율. 아직 안 그린 쪽은 1쪽 비율로 자리를 잡아 둔다.
  const [ratios, setRatios] = useState<Record<number, number>>({});
  // 지금 보고 있는 쪽. 보기를 바꿔도 이 쪽에서 이어서 본다.
  const [current, setCurrent] = useState(1);
  const [jump, setJump] = useState<Jump>({ page: 1, n: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const pdf = useRef<Pdf | null>(null);

  // 책갈피·메모
  const [annotations, setAnnotations] = useState<DocumentAnnotations>({ bookmarks: [], memos: [] });
  const [hidden, setHidden] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [panel, setPanel] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // 방문자: 책갈피 꽂기·메모 달기 버튼을 숨긴다 (보기·찾기·반응은 그대로)
  const readOnly = useReadOnly();
  const api = `/api/documents/${documentId}`;

  // 문서 안에서 찾기
  const [searching, setSearching] = useState(false);
  const [pattern, setPattern] = useState<RegExp | null>(null);
  // 찾기 칸은 보기마다 도구 줄 안에 새로 그려지므로, 보기를 바꿔도 남게 적은 말과 결과는 여기 둔다.
  const [searchText, setSearchText] = useState("");
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);

  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(([e]) => setBoxWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 넓은 화면에선 목록을 열면 뷰어를 그만큼 좁혀서 도구 줄과 쪽이 목록에 가리지 않게 한다.
  const [room, setRoom] = useState(0);
  useEffect(() => {
    if (!panel) return;
    const update = () => {
      const el = ref.current;
      if (!el || window.innerWidth < SPREAD_MIN_WIDTH) return setRoom(0);
      const right = el.getBoundingClientRect().right; // 안쪽 여백을 줘도 바깥 가장자리는 그대로다
      setRoom(Math.max(0, Math.ceil(right - (window.innerWidth - PANEL_WIDTH)) + 16));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [panel]);

  useEffect(() => {
    let alive = true;
    fetch(`${api}/annotations`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DocumentAnnotations | null) => {
        if (alive && d) {
          setAnnotations(d);
          setLoaded(true);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [api]);

  const goTo = useCallback(
    (page: number) => {
      const n = Math.min(Math.max(1, Math.round(page)), Math.max(1, pages));
      setCurrent(n);
      setJump((j) => ({ page: n, n: j.n + 1 }));
    },
    [pages],
  );

  async function run(url: string, method: "PUT" | "POST" | "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    const data = await annotationRequest(url, method, body);
    setBusy(false);
    if (data) setAnnotations({ bookmarks: data.bookmarks, memos: data.memos });
    return data;
  }

  const bookmarks = useMemo(() => new Set(annotations.bookmarks.map((b) => b.page)), [annotations.bookmarks]);
  const memosByPage = useMemo(() => groupMemos(annotations.memos), [annotations.memos]);
  const toggleBookmark = (page: number) => void run(`${api}/bookmarks/${page}`, bookmarks.has(page) ? "DELETE" : "PUT");

  /** 끌어 옮긴 자리는 바로 보여 주고 저장한다. 저장이 안 되면 원래 자리로 돌린다. */
  const moveMemo = (id: number, x: number, y: number) => {
    const prev = annotations;
    setAnnotations({ ...prev, memos: prev.memos.map((m) => (m.id === id ? { ...m, x, y } : m)) });
    void run(`${api}/memos/${id}`, "PATCH", { x, y }).then((d) => {
      if (!d) setAnnotations(prev);
    });
  };

  const closeMemo = () => {
    setActive(null);
    setDraft(null);
  };
  const togglePlacing = () => {
    setPlacing((on) => !on);
    setHidden(false);
    setDraft(null);
  };
  const toggleHidden = () => {
    setHidden((h) => !h);
    setPlacing(false);
    closeMemo();
  };

  /** 목록에서 메모를 누르면 그 쪽으로 가서 핀이 보이게 옮기고 말풍선을 연다. */
  function openMemo(m: DocumentMemo) {
    setDraft(null);
    if (!hidden) setActive(m.id);
    if (mode === "flip" || hidden) goTo(m.page);
    if (!hidden) {
      // 쪽이 바뀌어 핀이 그려진 뒤에 찾는다.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.querySelector(anchorSelector(m.id))?.scrollIntoView({ block: "center", inline: "center" })),
      );
    }
    if (window.innerWidth < SPREAD_MIN_WIDTH) setPanel(false); // 좁은 화면에선 목록이 뷰어를 다 가린다
  }

  // Ctrl+F 는 브라우저 찾기 대신 이 찾기를 연다. 브라우저 찾기는 아직 안 그린 쪽의 글자를 못 찾는다.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "f" || pages === 0) return;
      e.preventDefault();
      setSearching(true);
      document.querySelector<HTMLInputElement>("[data-pdf-search]")?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages]);

  // 댓글 알림을 눌러 ?memo=<id> 로 들어오면, 문서와 메모를 다 불러온 뒤 그 메모를 연다.
  const linkedMemo = useRef<number | null>(null);
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("memo"));
    if (Number.isInteger(id) && id > 0) linkedMemo.current = id;
  }, []);
  const ready = loaded && pages > 0 && !!boxWidth && !!ratios[1];
  useEffect(() => {
    const id = linkedMemo.current;
    if (!ready || id === null) return;
    linkedMemo.current = null;
    const m = annotations.memos.find((x) => x.id === id);
    if (m) openMemo(m);
    // 새로고침해도 다시 열리지 않게 주소에서 뺀다.
    const url = new URL(window.location.href);
    url.searchParams.delete("memo");
    window.history.replaceState(window.history.state, "", url);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 준비된 순간 한 번만
  }, [ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      if (active !== null || draft) closeMemo();
      else if (placing) setPlacing(false);
      else if (panel) setPanel(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const setRatio = (n: number, ratio: number) => setRatios((cur) => (cur[n] === ratio ? cur : { ...cur, [n]: ratio }));
  const ratio = (n: number) => ratios[n] ?? ratios[1];

  // 찾기에 쓰는 쪽마다의 글자
  const pageTexts = useRef<string[]>([]);
  const closeSearch = () => {
    setSearching(false);
    setPattern(null);
    setSearchText("");
    setSearchResult(null);
  };
  /** 쪽마다 글자를 한 번만 뽑아 두고 다시 쓴다. */
  const pageText = async (n: number) => {
    if (pageTexts.current[n] === undefined) {
      const content = await (await pdf.current!.getPage(n)).getTextContent();
      pageTexts.current[n] = content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? " " : "") : "")).join("");
    }
    return pageTexts.current[n];
  };

  const marked = bookmarks.has(current);
  const toolbar = (
    <>
      {searching && (
        <SearchBar
          pages={pages}
          current={current}
          text={searchText}
          setText={setSearchText}
          result={searchResult}
          setResult={setSearchResult}
          pageText={pageText}
          onPattern={setPattern}
          onJump={goTo}
          onClose={closeSearch}
        />
      )}
      <span className="ml-auto" />
      <IconToggle on={searching} onClick={() => (searching ? closeSearch() : setSearching(true))} label="문서에서 찾기 (Ctrl+F)">
        <SearchGlyph />
      </IconToggle>
      {!readOnly && (
        <>
          <IconToggle on={marked} onClick={() => toggleBookmark(current)} label={marked ? `${current}쪽 책갈피 빼기` : `${current}쪽에 책갈피 꽂기`}>
            <RibbonGlyph filled={marked} />
          </IconToggle>
          <IconToggle on={placing} solid onClick={togglePlacing} label={placing ? "메모 달기 끄기" : "메모 달기 (쪽 위의 자리를 눌러 메모)"}>
            <MemoGlyph />
          </IconToggle>
        </>
      )}
      <IconToggle on={hidden} solid onClick={toggleHidden} label={hidden ? "메모 보이기" : "메모 모두 가리기"}>
        <EyeGlyph off={hidden} />
      </IconToggle>
      <IconToggle on={panel} onClick={() => setPanel((p) => !p)} label="책갈피·메모 목록">
        <ListGlyph />
      </IconToggle>
      <span className="mx-1 h-4 w-px bg-line-soft" aria-hidden />
      <ModeSwitch mode={mode} onChange={setMode} />
    </>
  );
  const pageJump = <PageJump current={current} pages={pages} onJump={goTo} />;

  const activeMemo = active === null ? null : (annotations.memos.find((m) => m.id === active) ?? null);
  // 가리기 모드에선 말풍선도 열지 않는다.
  const target: MemoTarget | null = hidden ? null : draft ? "draft" : activeMemo ? activeMemo.id : null;

  return (
    <div ref={ref} style={panel && room ? { paddingRight: room } : undefined}>
      <AnnoProvider
        value={{
          meId,
          bookmarks,
          memosByPage,
          hidden,
          placing,
          active: target,
          draft,
          open: (id) => {
            setDraft(null);
            setActive(id);
          },
          place: (d) => {
            setActive(null);
            setDraft(d);
          },
          toggleBookmark,
          move: moveMemo,
        }}
      >
        <SearchPattern value={pattern}>
          <Document
            file={url}
            options={options}
            // 기본값(Suspense)이면 새로 보이는 쪽이 불러오는 동안 위쪽 Suspense 까지 멈춰 뷰어 전체가 대체 화면으로 바뀌고
            // 스크롤이 맨 위로 돌아간다. loading/error 속성으로 쪽마다 따로 처리한다. (Page 도 이 값을 물려받는다)
            suspense={false}
            onLoadSuccess={(doc) => {
              pdf.current = doc;
              setPages(doc.numPages);
              doc.getPage(1).then((p) => setRatio(1, ratioOf(p)), () => {});
            }}
            loading={<Status>불러오는 중…</Status>}
            error={<Status danger>PDF 를 열 수 없습니다.</Status>}
          >
            {boxWidth &&
              ratios[1] &&
              (mode === "scroll" ? (
                <ScrollView
                  pages={pages}
                  width={Math.min(960, boxWidth) - 2}
                  ratio={ratio}
                  setRatio={setRatio}
                  current={current}
                  onCurrent={setCurrent}
                  jump={jump}
                  pageJump={pageJump}
                  toolbar={toolbar}
                />
              ) : (
                <FlipView
                  pages={pages}
                  boxWidth={boxWidth}
                  ratio={ratio}
                  setRatio={setRatio}
                  current={current}
                  onCurrent={setCurrent}
                  jump={jump}
                  placing={placing}
                  onPlacingOff={() => setPlacing(false)}
                  pageJump={pageJump}
                  toolbar={toolbar}
                />
              ))}
          </Document>
        </SearchPattern>
      </AnnoProvider>

      {target !== null && (
        <MemoPopover
          key={target === "draft" ? `draft-${draft!.page}` : target} // 새 메모 자리를 끌어 옮겨도 적던 내용이 남게 x, y 는 빼 둔다
          target={target}
          memo={activeMemo}
          number={activeMemo ? (memosByPage.get(activeMemo.page) ?? []).indexOf(activeMemo) + 1 : null}
          location={`${activeMemo?.page ?? draft?.page ?? current}쪽`}
          meId={meId}
          busy={busy}
          onClose={closeMemo}
          onSave={async (body) => {
            if (target === "draft") {
              const data = await run(`${api}/memos`, "POST", { ...draft, body });
              if (!data) return false;
              setDraft(null);
              setActive(data.id ?? null);
              return true;
            }
            return !!(await run(`${api}/memos/${target}`, "PATCH", { body }));
          }}
          onDelete={async () => {
            const ok = !!(await run(`${api}/memos/${target}`, "DELETE"));
            if (ok) setActive(null);
            return ok;
          }}
          onComment={async (body) => !!(await run(`${api}/memos/${target}/comments`, "POST", { body }))}
          onDeleteComment={async (id) => !!(await run(`${api}/memos/${target}/comments/${id}`, "DELETE"))}
          renderReactions={(kind, id) => {
            const reactions =
              kind === "memo" ? activeMemo?.reactions : activeMemo?.comments.find((c) => c.id === id)?.reactions;
            if (!reactions) return null;
            return (
              <ReactionBar
                className={kind === "memo" ? "mt-2.5" : "mt-1"}
                reactions={reactions}
                meId={meId}
                onToggle={async (key) => {
                  // 반응 줄이 먼저 바꿔 보여 주므로 busy 로 막지 않는다.
                  const data = await annotationRequest(`${api}/reactions`, "POST", { kind, id, key });
                  if (data) setAnnotations({ bookmarks: data.bookmarks, memos: data.memos });
                }}
              />
            );
          }}
        />
      )}

      {panel && (
        <AnnotationPanel
          annotations={annotations}
          hidden={hidden}
          current={current}
          active={target}
          onClose={() => setPanel(false)}
          onJump={(p) => {
            goTo(p);
            if (window.innerWidth < SPREAD_MIN_WIDTH) setPanel(false);
          }}
          onOpenMemo={openMemo}
          onRemoveBookmark={(p) => void run(`${api}/bookmarks/${p}`, "DELETE")}
        />
      )}
    </div>
  );
}

/** 쪽 번호를 적고 Enter 로 바로 가는 칸 */
function PageJump({ current, pages, onJump }: { current: number; pages: number; onJump: (page: number) => void }) {
  const [text, setText] = useState<string | null>(null); // 적는 중일 때만 값이 있다
  const commit = () => {
    const n = Number(text);
    if (text && Number.isInteger(n) && n > 0) onJump(n);
    setText(null);
  };
  return (
    <span className="flex items-center gap-1 text-[11px] text-muted tabular-nums">
      <input
        value={text ?? String(current)}
        onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onFocus={(e) => {
          setText(String(current));
          e.currentTarget.select();
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur(); // blur 에서 commit
          else if (e.key === "Escape") {
            setText("");
            e.currentTarget.blur();
          }
        }}
        inputMode="numeric"
        enterKeyHint="go"
        aria-label={`쪽 번호 (1–${pages})`}
        title="쪽 번호를 적고 Enter"
        className="h-7 w-12 rounded-md bg-wash text-center text-ink tabular-nums transition-colors hover:bg-line-soft focus:bg-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
      <span>/ {pages}</span>
    </span>
  );
}

/**
 * 찾을 말을 적고 Enter. 찾은 말이 든 쪽을 차례로 오간다 (Enter·↓ 다음, Shift+Enter·↑ 이전).
 * 처음에는 지금 쪽이나 그 뒤로 가장 가까운 쪽으로 간다.
 */
function SearchBar({
  pages,
  current,
  text,
  setText,
  result,
  setResult,
  pageText,
  onPattern,
  onJump,
  onClose,
}: {
  pages: number;
  current: number;
  text: string;
  setText: (text: string) => void;
  result: SearchResult | null;
  setResult: (result: SearchResult | null) => void;
  pageText: (page: number) => Promise<string>;
  onPattern: (re: RegExp | null) => void;
  onJump: (page: number) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = useRef(0); // 새로 찾기 시작하면 앞선 찾기는 버린다
  const input = useRef<HTMLInputElement>(null);

  async function search(query: string) {
    const re = searchPattern(query);
    const id = ++run.current;
    if (!re) {
      setBusy(false);
      setResult(null);
      onPattern(null);
      return;
    }
    setBusy(true);
    const hits: Hit[] = [];
    for (let n = 1; n <= pages; n++) {
      const count = (await pageText(n).catch(() => "")).match(re)?.length ?? 0;
      if (run.current !== id) return;
      if (count) hits.push({ page: n, count });
    }
    setBusy(false);
    const index = Math.max(0, hits.findIndex((h) => h.page >= current));
    setResult({ query, hits, index });
    onPattern(re);
    if (hits.length) onJump(hits[index].page);
  }

  function step(by: number) {
    if (!result?.hits.length) return;
    const index = (result.index + by + result.hits.length) % result.hits.length;
    setResult({ ...result, index });
    onJump(result.hits[index].page);
  }

  const total = result?.hits.reduce((sum, h) => sum + h.count, 0) ?? 0;
  const status = busy
    ? "찾는 중…"
    : !result
      ? ""
      : result.hits.length
        ? `${result.index + 1}/${result.hits.length}쪽 · ${total}건`
        : "없음";

  return (
    <span className="flex items-center gap-1 text-[11px] text-muted tabular-nums">
      <span className="relative flex">
        <input
          ref={input}
          data-pdf-search
          autoFocus={!text} // 보기를 바꿔 다시 그려질 때는 포커스를 가져가지 않는다
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 는 글자 확정
            if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const by = e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey) ? -1 : 1;
              if (result && result.query === text) step(by);
              else void search(text);
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
          enterKeyHint="search"
          placeholder="문서에서 찾기"
          aria-label="문서에서 찾기"
          className="h-7 w-36 rounded-md bg-wash pr-7 pl-2 text-[12px] text-ink transition-colors focus:bg-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
        {text && (
          <button
            onClick={() => {
              run.current++; // 찾는 중이었으면 그만둔다
              setBusy(false);
              setText("");
              setResult(null);
              onPattern(null);
              input.current?.focus();
            }}
            aria-label="지우기"
            title="지우기"
            className="absolute inset-y-0 right-0 flex w-7 items-center justify-center text-ink"
          >
            <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>
        )}
      </span>
      <span aria-live="polite">{status}</span>
      {!!result?.hits.length && result.query === text && (
        <>
          <Button size="sm" variant="subtle" onClick={() => step(-1)} aria-label="이전 찾은 쪽" title="이전 (Shift+Enter)">
            ‹
          </Button>
          <Button size="sm" variant="subtle" onClick={() => step(1)} aria-label="다음 찾은 쪽" title="다음 (Enter)">
            ›
          </Button>
        </>
      )}
    </span>
  );
}

function IconToggle({
  on,
  solid,
  onClick,
  label,
  children,
}: {
  on: boolean;
  /** 켜져 있으면 검정 바탕 (모드 전환 버튼) */
  solid?: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`flex size-8 shrink-0 items-center justify-center border transition-colors ${
        on && solid ? "border-transparent bg-ink text-paper" : on ? "border-transparent text-ink" : "border-transparent text-muted hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

type ViewProps = {
  pages: number;
  ratio: (n: number) => number;
  setRatio: (n: number, ratio: number) => void;
  current: number;
  onCurrent: (page: number) => void;
  jump: Jump;
  /** 쪽 번호 칸 */
  pageJump: ReactNode;
  /** 도구 줄 오른쪽에 붙는 책갈피·메모 도구와 보기 전환 버튼 */
  toolbar: ReactNode;
};

/**
 * 보기 위에 붙어 있는 도구 줄. 크게 보며 내려가도 위에 남는다.
 * sticky 는 스크롤 영역(PageShell 의 <main>)의 안쪽 여백(py-8 md:py-14)부터 재므로, 그만큼 위로 당겨 맨 위 가장자리에 붙인다.
 */
function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div data-pdf-toolbar className="sticky -top-8 z-10 mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 bg-paper py-2 md:-top-14">
      {children}
    </div>
  );
}

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="flex items-center">
      {(["scroll", "flip"] as const).map((m) => {
        const label = m === "scroll" ? "스크롤로 보기" : "넘겨보기";
        return (
          <button
            key={m}
            onClick={() => onChange(m)}
            aria-pressed={mode === m}
            aria-label={label}
            title={label}
            className={`flex size-8 items-center justify-center transition-colors ${mode === m ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {m === "scroll" ? <ScrollGlyph /> : <SpreadGlyph />}
          </button>
        );
      })}
    </div>
  );
}

/** 돋보기 */
function SearchGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.3 10.3l4 4" />
    </svg>
  );
}

/** 위아래로 이어진 쪽 */
function ScrollGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="4" y="1.5" width="8" height="6" />
      <rect x="4" y="9.5" width="8" height="5" />
    </svg>
  );
}

/** 네 방향 화살표: 끌어서 옮기기 */
function MoveGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M8 1.5v13M1.5 8h13" />
      <path d="M6 3.5l2-2 2 2M6 12.5l2 2 2-2M3.5 6l-2 2 2 2M12.5 6l2 2-2 2" />
    </svg>
  );
}

/** 펼친 두 쪽 */
function SpreadGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="1.5" y="3" width="6.5" height="10" />
      <rect x="8" y="3" width="6.5" height="10" />
    </svg>
  );
}

function ScrollView({ pages, width, ratio, setRatio, current, onCurrent, jump, pageJump, toolbar }: ViewProps & { width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // 스스로 옮기는 중에는 스크롤로 지금 쪽을 다시 셈하지 않는다(가려던 쪽이 덮이지 않게).
  const jumping = useRef(false);

  // 스크롤할 때마다 화면 위쪽 1/3 지점에 걸친 쪽을 지금 쪽으로 본다.
  useEffect(() => {
    const main = ref.current?.closest("main");
    if (!main) return;
    let frame = 0;
    const update = () => {
      const items = ref.current?.children;
      if (!items?.length) return;
      const line = main.getBoundingClientRect().top + main.clientHeight / 3;
      let lo = 0;
      let hi = items.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (items[mid].getBoundingClientRect().top <= line) lo = mid;
        else hi = mid - 1;
      }
      onCurrent(lo + 1);
    };
    const onScroll = () => {
      if (jumping.current) {
        jumping.current = false;
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("scroll", onScroll);
    };
  }, [onCurrent]);

  // 쪽 번호로 가기. 처음 그릴 때는 보던 쪽(넘겨보기에서 넘어온 경우)으로 옮긴다.
  const first = useRef(current);
  useEffect(() => {
    const target = jump.n === 0 ? first.current : jump.page;
    if (jump.n === 0 && target === 1) return;
    const el = ref.current?.children[target - 1];
    const main = ref.current?.closest("main");
    if (!el || !main) return;
    const bar = main.querySelector("[data-pdf-toolbar]")?.getBoundingClientRect().height ?? 0;
    const top = Math.round(main.scrollTop + el.getBoundingClientRect().top - main.getBoundingClientRect().top - bar - 8);
    if (top !== main.scrollTop) jumping.current = true;
    main.scrollTo({ top });
    onCurrent(target);
  }, [jump, onCurrent]);

  return (
    <>
      <Toolbar>
        {pageJump}
        {toolbar}
      </Toolbar>
      <div ref={ref} className="flex flex-col items-center gap-4">
        {Array.from({ length: pages }, (_, i) => (
          <LazyPage key={i} pageNumber={i + 1} width={width} ratio={ratio(i + 1)} onRatio={(r) => setRatio(i + 1, r)} />
        ))}
      </div>
      <p className="mt-4 text-center text-[11px] text-muted tabular-nums">{pages}쪽</p>
    </>
  );
}

function LazyPage({
  pageNumber,
  width,
  ratio,
  onRatio,
}: {
  pageNumber: number;
  width: number;
  ratio: number;
  onRatio: (ratio: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current!;
    // 본문은 PageShell 의 <main> 안에서 스크롤되므로 그 영역을 기준으로 본다.
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), {
      root: el.closest("main"),
      rootMargin: NEAR_MARGIN,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    // 그리기 전에도, 지운 뒤에도 같은 높이를 차지해서 스크롤이 튀지 않는다.
    <div ref={ref}>
      <PageBox pageNumber={pageNumber} width={width} ratio={ratio} onRatio={onRatio} show={near} />
    </div>
  );
}

/** 테두리 친 한 쪽. 그리기 전에는 같은 크기의 빈 자리만 차지한다. 위에 책갈피·메모 층을 얹는다. */
function PageBox({
  pageNumber,
  width,
  ratio,
  onRatio,
  show = true,
  className = "",
}: {
  pageNumber: number;
  width: number;
  ratio: number;
  onRatio: (ratio: number) => void;
  show?: boolean;
  className?: string;
}) {
  const pattern = useContext(SearchPattern);
  const renderText = useMemo<PageProps["customTextRenderer"]>(
    () => (pattern ? ({ str }) => markMatches(str, pattern) : undefined),
    [pattern],
  );
  return (
    <div className={`group/page relative ${className}`} style={{ width: width + 2, height: Math.round(width * ratio) + 2 }}>
      <div className="size-full overflow-hidden box-soft bg-wash/40">
        {show && (
          <Page
            pageNumber={pageNumber}
            width={width}
            loading={null}
            customTextRenderer={renderText}
            onLoadSuccess={(p) => onRatio(ratioOf(p))}
          />
        )}
      </div>
      {/* 테두리 안쪽(실제 쪽 영역)에 맞춰 얹어야 메모 위치 비율이 쪽과 맞는다 */}
      <div className="absolute inset-px">
        <PageOverlay page={pageNumber} />
      </div>
    </div>
  );
}

/** 넘겨보기에서 한 번에 보이는 쪽 묶음. 양면이면 1쪽은 표지로 혼자, 그다음부터 2–3, 4–5 … */
function makeSpreads(pages: number, single: boolean) {
  const all = Array.from({ length: pages }, (_, i) => i + 1);
  if (single) return all.map((n) => [n]);
  const spreads = [[1]];
  for (let n = 2; n <= pages; n += 2) spreads.push(n + 1 <= pages ? [n, n + 1] : [n]);
  return spreads;
}

function FlipView({
  pages,
  boxWidth,
  ratio,
  setRatio,
  current: page,
  onCurrent: setPage,
  jump,
  placing,
  onPlacingOff,
  pageJump,
  toolbar,
}: ViewProps & { boxWidth: number; placing: boolean; onPlacingOff: () => void }) {
  const single = boxWidth < SPREAD_MIN_WIDTH;
  const spreads = makeSpreads(pages, single);
  // page 는 지금 보는 쪽이고, 그 쪽이 든 묶음을 보여 준다. 양면/한 쪽 전환이 일어나도 보던 쪽을 그대로 둔다.
  const [zoom, setZoom] = useState(FIT);
  const index = Math.max(0, spreads.findIndex((s) => s.includes(page)));
  const spread = spreads[index];

  const ref = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const direction = useRef(0);

  // 옮기기 모드: 끌어서 화면을 옮긴다. 꺼져 있으면 끌기는 원래대로 글자 선택이다.
  const [panOn, setPan] = useState(false);
  const pan = panOn && !placing; // 메모 달기 중에는 누르기가 자리 찍기다
  const [dragging, setDragging] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null); // 옆으로 넘치는 영역
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const mainOf = () => scrollerRef.current?.closest("main") ?? null; // 위아래는 본문이 스크롤된다

  const go = (step: number) => {
    const next = spreads[index + step];
    if (!next) return;
    direction.current = step;
    void playPageFlip();
    setPage(next[0]);
  };
  const zoomBy = (step: number) => setZoom((z) => Math.min(ZOOMS.length - 1, Math.max(0, z + step)));

  // 쪽 번호로 갈 때도 앞뒤 방향으로 넘기는 것처럼 보여 준다.
  // 아래의 밀려 들어오는 effect 보다 먼저 선언해야 같은 커밋에서 방향이 먼저 정해진다.
  const seen = useRef({ n: jump.n, index });
  useEffect(() => {
    const prev = seen.current;
    if (prev.n !== jump.n && index !== prev.index) {
      direction.current = Math.sign(index - prev.index);
      void playPageFlip();
    }
    seen.current = { n: jump.n, index };
  }, [jump.n, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // 브라우저 확대 같은 단축키는 그대로 둔다
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
      else if (e.key === "+" || e.key === "=") zoomBy(1);
      else if (e.key === "-") zoomBy(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // 넘길 때 넘긴 방향에서 살짝 밀려 들어오고, 크게 보며 내려가 있었으면 새 쪽의 맨 위로 올린다.
  useEffect(() => {
    if (!direction.current || !stageRef.current || !ref.current) return;
    const main = ref.current.closest("main");
    if (main) {
      const top = ref.current.getBoundingClientRect().top - main.getBoundingClientRect().top;
      if (top < 0) main.scrollBy({ top });
    }
    const anim = animate(stageRef.current, {
      opacity: [0, 1],
      translateX: [direction.current * 16, 0],
      duration: 320,
      ease: "outCubic",
    });
    direction.current = 0;
    return () => void anim.revert();
  }, [index]);

  // 100% 는 한 묶음이 화면 너비에 꽉 차는 크기. 그보다 크게 보면 옆으로도 밀어서 본다.
  const column = single ? boxWidth - 2 : Math.floor((boxWidth - 4) / 2);
  const width = Math.floor(column * ZOOMS[zoom]);
  const label = spread.length > 1 ? `${spread[0]}–${spread[1]}` : `${spread[0]}`;

  return (
    <div ref={ref}>
      <Toolbar>
        <Button size="sm" variant="subtle" onClick={() => go(-1)} disabled={index === 0} aria-label="이전 쪽" title="이전 쪽 (←)">
          ‹
        </Button>
        <span title={`${label}쪽`}>{pageJump}</span>
        <Button
          size="sm"
          variant="subtle"
          onClick={() => go(1)}
          disabled={index === spreads.length - 1}
          aria-label="다음 쪽"
          title="다음 쪽 (→)"
        >
          ›
        </Button>
        <span className="ml-3 flex items-center gap-1">
          <Button size="sm" variant="subtle" onClick={() => zoomBy(-1)} disabled={zoom === 0} aria-label="작게" title="작게 (-)">
            −
          </Button>
          <button
            onClick={() => setZoom(FIT)}
            title="화면 너비에 맞추기"
            className="min-w-11 text-center text-[11px] text-muted tabular-nums hover:text-ink"
          >
            {Math.round(ZOOMS[zoom] * 100)}%
          </button>
          <Button
            size="sm"
            variant="subtle"
            onClick={() => zoomBy(1)}
            disabled={zoom === ZOOMS.length - 1}
            aria-label="크게"
            title="크게 (+)"
          >
            +
          </Button>
        </span>
        <button
          onClick={() => {
            if (placing) {
              onPlacingOff();
              setPan(true);
            } else setPan((on) => !on);
          }}
          aria-pressed={pan}
          aria-label="옮기기 모드"
          title={pan ? "옮기기 모드 끄기 (끌어서 글자 선택)" : "옮기기 모드 (끌어서 화면 옮기기)"}
          className={`ml-3 flex size-8 items-center justify-center border transition-colors ${
            pan ? "border-transparent bg-ink text-paper" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <MoveGlyph />
        </button>
        {toolbar}
      </Toolbar>
      <div
        ref={scrollerRef}
        // 글자 레이어가 cursor: text 를 따로 걸어 두므로, 옮기기 모드에선 안쪽 전부가 손 모양을 물려받게 한다.
        className={`thin-scroll overflow-x-auto pt-px ${
          pan ? `select-none [&_*]:cursor-[inherit]! ${dragging ? "cursor-grabbing" : "cursor-grab"}` : ""
        }`}
        onPointerDown={(e) => {
          const main = mainOf();
          if (!pan || e.button !== 0 || !main) return;
          e.preventDefault(); // 글자 선택·링크 끌기가 시작되지 않게
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: main.scrollTop };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          const main = mainOf();
          if (!d || !main) return;
          e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
          main.scrollTop = d.top - (e.clientY - d.y);
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
      >
        {/* 화면보다 넓어지면 가운데 정렬로는 왼쪽이 잘리므로 w-max + mx-auto 로 두고 옆으로 밀어서 본다 */}
        <div ref={stageRef} className="mx-auto flex w-max">
          {spread.map((n, i) => (
            <PageBox
              key={n}
              pageNumber={n}
              width={width}
              ratio={ratio(n)}
              onRatio={(r) => setRatio(n, r)}
              className={i > 0 ? "-ml-px" : ""} // 가운데 접히는 선은 한 줄로
            />
          ))}
        </div>
      </div>
    </div>
  );
}
