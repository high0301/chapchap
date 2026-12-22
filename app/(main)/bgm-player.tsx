"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  ChevronDown,
  ExternalLink,
  ListMusic,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { cx } from "@/lib/cx";
import { bgmAudioUrl, type BgmTrack } from "@/lib/bgm-shared";
import { getPageBgm, getServerPageBgm, subscribePageBgm } from "@/lib/bgm-page";
import { getBgmPrefs, getServerBgmPrefs, setBgmPrefs, subscribeBgmPrefs } from "@/lib/bgm-prefs";
import {
  BGM_CHANNEL,
  BGM_POPUP_FEATURES,
  BGM_POPUP_NAME,
  BGM_POPUP_PATH,
  type BgmHandoff,
  type BgmList,
  type BgmMessage,
} from "@/lib/bgm-popup";
import {
  createYouTubeIframe,
  loadYouTubeApi,
  YT_STATE,
  youTubeErrorMessage,
  type YTPlayer,
} from "@/lib/youtube-iframe";

/**
 * 화면 위에 떠 있는 BGM 플레이어 (Settings → BGM 의 재생 목록). 기본 자리는 오른쪽 위이고, 막대를 끌어 아무 데나 옮길 수 있다.
 * 기본은 한 줄짜리 작은 막대이고, 목록 버튼으로 재생 목록·음량을 펼친다. 최소화하면 동그란 버튼만 남는다.
 * 사이트 틀(layout)에 있어서 메뉴를 옮겨 다녀도 끊기지 않는다.
 *
 * 유튜브 곡은 유튜브 공식 플레이어로 영상과 함께 나온다. 약관상 플레이어를 숨긴 채 소리만 틀 수 없으므로,
 * 최소화하면 영상을 멈추고, 영상은 200px 높이 이상으로 보인다. (lib/youtube-iframe.ts)
 * 영상이 화면을 가리지 않게 팝업 창으로 따로 띄울 수 있다. 그동안 여기에는 "팝업에서 재생 중" 막대만 남는다. (lib/bgm-popup.ts)
 */
export function BgmPlayer({ tracks: siteTracks }: { tracks: BgmTrack[] }) {
  const prefs = useSyncExternalStore(subscribeBgmPrefs, getBgmPrefs, getServerBgmPrefs);
  // 로그 방은 머리줄·탭 줄 오른쪽에 버튼이 있어서 플레이어를 채팅 페인 위쪽으로 내린다.
  // 정확한 자리는 그려진 뒤 아래 측정에서 맞추고, 그 전에는 머리줄(h-16)+탭 줄(h-10) 아래에 둔다.
  const pathname = usePathname();
  const belowHeader = /^\/log\/\d+$/.test(pathname);
  // 로그 방·프로필 화면이 올린 BGM 이 있으면 사이트 전체 BGM 대신 그것을 튼다
  const page = useSyncExternalStore(subscribePageBgm, getPageBgm, getServerPageBgm);
  const onPage = !!page && page.tracks.length > 0;
  const tracks = onPage ? page.tracks : siteTracks;
  const source = onPage ? page.key : SITE;
  const label = onPage ? page.label : "Site BGM";

  // ---------- 팝업 창 ----------
  // 팝업이 열려 있으면 (이 창이 열었든 다른 탭이 열었든) 여기서는 틀지 않고, 고른 목록만 팝업에 보낸다.
  const [popupOn, setPopupOn] = useState(false);
  /** 팝업이 닫힌 뒤 이어 걸 곡과 자리 */
  const [resume, setResume] = useState<BgmHandoff | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  /** 이 창이 연 팝업에 넘길 곡과 자리 (팝업이 준비되면 보낸다) */
  const handoff = useRef<BgmHandoff | null>(null);
  const list = useRef<BgmList>({ tracks, source, label });
  useEffect(() => {
    list.current = { tracks, source, label };
  });
  useEffect(() => {
    const ch = new BroadcastChannel(BGM_CHANNEL);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<BgmMessage>) => {
      const m = e.data;
      if (m.t === "open") setPopupOn(true);
      else if (m.t === "ready") {
        // 팝업이 열렸다 (다시 읽혀도 온다). 목록을 보내고, 이 창이 열었으면 이어 틀 자리도 함께 보낸다.
        setPopupOn(true);
        ch.postMessage({ t: "list", ...list.current, start: handoff.current } satisfies BgmMessage);
        handoff.current = null;
      } else if (m.t === "closed") {
        setPopupOn(false);
        // 닫은 자리에서 멈춘 채 이어 둔다 (여기서 바로 틀면 영상이 다시 화면을 가린다)
        setResume(m.state && { ...m.state, play: false });
      }
    };
    ch.postMessage({ t: "ping" } satisfies BgmMessage);
    return () => {
      ch.close();
      channel.current = null;
    };
  }, []);
  // 팝업이 아무 말 없이 사라질 수도 있다 (닫는 신호 없이 꺼진 탭 등). 열려 있는 동안 가끔 물어보고, 답이 없으면 여기로 돌아온다.
  useEffect(() => {
    const ch = channel.current;
    if (!popupOn || !ch) return;
    let answered = true;
    const onMessage = (e: MessageEvent<BgmMessage>) => {
      if (e.data.t === "open" || e.data.t === "ready") answered = true;
    };
    ch.addEventListener("message", onMessage);
    const timer = setInterval(() => {
      if (!answered) return setPopupOn(false);
      answered = false;
      ch.postMessage({ t: "ping" } satisfies BgmMessage);
    }, POPUP_CHECK_MS);
    return () => {
      clearInterval(timer);
      ch.removeEventListener("message", onMessage);
    };
  }, [popupOn]);

  /** 팝업을 닫고 여기서 다시 듣는다. 팝업이 닫히며 틀던 자리를 보내 오고, 답이 없으면 그냥 돌아온다. */
  function closePopup() {
    channel.current?.postMessage({ t: "close" } satisfies BgmMessage);
    setTimeout(() => setPopupOn(false), 800);
  }

  // 메뉴를 옮겨 목록이 바뀌면 (전체 ↔ 로그 방·프로필 BGM) 팝업도 그 목록을 튼다
  const listKey = `${source}|${tracks.map((t) => t.id).join(",")}`;
  useEffect(() => {
    if (popupOn) channel.current?.postMessage({ t: "list", ...list.current } satisfies BgmMessage);
  }, [popupOn, listKey]);

  /** 팝업을 연다. 누른 자리에서 바로 열어야 막히지 않는다. 막혔으면 false */
  function openPopup(state: BgmHandoff | null) {
    const w = window.open(BGM_POPUP_PATH, BGM_POPUP_NAME, BGM_POPUP_FEATURES);
    if (!w) return false;
    handoff.current = state;
    setResume(null);
    setPopupOn(true);
    return true;
  }

  // 기본 자리(오른쪽 위)에서는 본문 스크롤바가 있으면 그 왼쪽으로 살짝 떨어져 선다 (스크롤바와 겹쳐 보이지 않게).
  // 그리고 플레이어가 가리는 오른쪽 폭을 본문 영역에 --bgm-reserve 로 알려 준다 (설정 화면의 붙어 있는 탭 줄이 그만큼 비켜 선다)
  // 끌어 옮긴 뒤에는 저장한 비율 자리에 서고, 펼치거나 창 크기가 바뀌어도 화면 안에 머문다.
  // 옮길 수 있는 곳은 브라우저 화면 전체다 (왼쪽 메뉴 위도 된다).
  const box = useRef<HTMLDivElement>(null);
  const pos = prefs.pos;
  useEffect(() => {
    const el = box.current;
    const body = el?.closest<HTMLElement>(".site-body");
    if (!el || !body) return;
    const gap = () => (window.innerWidth >= 768 ? 6 : 4);
    // 플레이어가 올라앉는 스크롤 영역: 본문 오른쪽 끝에 닿은 세로 스크롤 영역 중 가장 아래에서 시작하는 것.
    // 보통 화면은 <main>, 로그 방은 오른쪽 채팅 페인(머리줄·탭 줄 아래)이다. 지난 화면이 숨은 채 남아 있을 수 있어 보이는 것만 본다.
    const target = () => {
      const right = body.getBoundingClientRect().right;
      let best: HTMLElement | undefined;
      for (const m of body.querySelectorAll<HTMLElement>("main, .thin-scroll")) {
        if (m.offsetParent === null || m.contains(el)) continue;
        const r = m.getBoundingClientRect();
        if (Math.abs(r.right - right) >= 1 || r.height < 120) continue;
        if (!best || r.top > best.getBoundingClientRect().top) best = m;
      }
      return best;
    };
    /** 기본 자리의 위쪽 (그 영역의 위쪽 모서리에 붙인다: 머리줄·탭 줄의 버튼을 가리지 않게) */
    const homeTop = (area = target()) => {
      const offset = area ? area.getBoundingClientRect().top - body.getBoundingClientRect().top : 0;
      return offset > 1 ? Math.round(offset + gap()) : null;
    };
    /** 화면 안에서 움직일 수 있는 폭·높이 */
    const room = () => ({
      w: Math.max(0, window.innerWidth - el.offsetWidth - gap() * 2),
      h: Math.max(0, window.innerHeight - el.offsetHeight - gap() * 2),
    });
    /** 화면 기준 자리(px)를 본문 영역 기준 left·top 으로 둔다 (플레이어는 본문 영역 안에 놓여 있다) */
    const put = (left: number, top: number) => {
      const b = body.getBoundingClientRect();
      el.style.left = `${Math.round(left - b.left)}px`;
      el.style.top = `${Math.round(top - b.top)}px`;
      el.style.right = "auto";
    };
    // 끄는 동안에는 다시 재지 않는다 (재면 저장된 자리로 되돌아가 끌던 것이 튄다)
    let dragging = false;
    const measure = () => {
      if (dragging) return;
      if (pos) {
        const r = room();
        put(gap() + pos.x * r.w, gap() + pos.y * r.h);
        return body.style.removeProperty("--bgm-reserve");
      }
      const area = target();
      const top = homeTop(area);
      el.style.left = "";
      el.style.top = top === null ? "" : `${top}px`;
      // 스크롤바가 있으면 그 왼쪽으로 살짝 떨어져 선다
      const scrollbar = area ? area.offsetWidth - area.clientWidth : 0;
      el.style.right = scrollbar > 0 ? `${scrollbar + SCROLLBAR_GAP}px` : "";
      if (el.offsetWidth === 0) return body.style.removeProperty("--bgm-reserve");
      const reserve = body.getBoundingClientRect().right - el.getBoundingClientRect().left + 12;
      body.style.setProperty("--bgm-reserve", `${Math.round(reserve)}px`);
    };

    /** 기본 자리(오른쪽 위)의 화면 기준 left·top */
    const home = () => {
      const area = target();
      const b = body.getBoundingClientRect();
      const scrollbar = area ? area.offsetWidth - area.clientWidth : 0;
      const right = scrollbar > 0 ? scrollbar + SCROLLBAR_GAP : gap();
      return { left: b.right - right - el.offsetWidth, top: b.top + (homeTop(area) ?? gap()) };
    };
    /** 화면 밖으로 너무 많이 나가 놓을 수 없는 자리인지 (조금 걸친 정도는 놓을 때 안으로 당긴다) */
    const outside = (left: number, top: number) =>
      left < -DROP_SLACK ||
      top < -DROP_SLACK ||
      left + el.offsetWidth > window.innerWidth + DROP_SLACK ||
      top + el.offsetHeight > window.innerHeight + DROP_SLACK;

    // 막대(data-bgm-drag)를 끌어 옮긴다. 조금(5px) 움직이기 전까지는 그냥 누르기라서 막대의 버튼이 그대로 눌린다.
    // 끄는 동안은 손가락·마우스를 그대로 따라가고, 놓을 수 없는 자리면 붉게 엷어진다. 거기서 놓으면 원래 자리로 돌아간다.
    const onDown = (e: PointerEvent) => {
      const handle = e.button === 0 && (e.target as Element).closest<HTMLElement>("[data-bgm-drag]");
      if (!handle || dragging) return;
      const r = el.getBoundingClientRect();
      const from = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      let moved = false;
      const at = (ev: PointerEvent) => ({ left: from.left + ev.clientX - from.x, top: from.top + ev.clientY - from.y });
      const onMove = (ev: PointerEvent) => {
        if (!moved) {
          if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 5) return;
          moved = true;
          dragging = true;
          // 끄는 동안 영상(iframe) 위를 지나도 놓치지 않게 잡아 둔다 (이미 뗀 포인터면 못 잡아도 끌기는 이어진다)
          try {
            handle.setPointerCapture(ev.pointerId);
          } catch {}
        }
        const p = at(ev);
        put(p.left, p.top);
        if (outside(p.left, p.top)) el.dataset.drop = "bad";
        else delete el.dataset.drop;
      };
      // 플레이어가 떠난 자리에 링크·그림이 있으면 브라우저가 그것을 끌기 시작하며 이 끌기를 끊는다. 누르고 있는 동안 막는다.
      const noNativeDrag = (ev: DragEvent) => ev.preventDefault();
      const end = (ev: PointerEvent) => {
        window.removeEventListener("dragstart", noNativeDrag);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        if (!moved) return;
        dragging = false;
        delete el.dataset.drop;
        // 끌고 난 뒤 따라오는 누르기는 막대 버튼을 누른 것이 아니다
        const stop = (c: Event) => c.stopPropagation();
        window.addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", stop, true), 0);
        const p = at(ev);
        // 끄는 도중 끊겼거나 (터치가 스크롤로 넘어감 등) 놓을 수 없는 자리면 원래 자리로
        if (ev.type === "pointercancel" || outside(p.left, p.top)) return measure();
        // 기본 자리 바로 옆에 놓으면 기본 자리로 돌아간다
        const h = home();
        if (Math.abs(p.left - h.left) < SNAP_HOME && Math.abs(p.top - h.top) < SNAP_HOME) {
          if (!pos) measure(); // 이미 기본 자리면 다시 그려지지 않으니 직접 되돌린다
          return setBgmPrefs({ pos: null });
        }
        // 조금 걸친 것은 화면 안으로 당겨 놓는다
        const g = gap();
        const rm = room();
        const left = Math.min(Math.max(p.left, g), g + rm.w);
        const top = Math.min(Math.max(p.top, g), g + rm.h);
        put(left, top);
        setBgmPrefs({ pos: { x: rm.w ? (left - g) / rm.w : 0, y: rm.h ? (top - g) / rm.h : 0 } });
      };
      window.addEventListener("dragstart", noNativeDrag);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    };
    el.addEventListener("pointerdown", onDown);

    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(body);
    // 글이 늘어 스크롤바가 생기는 것은 안쪽 요소의 크기로 안다. 새 화면은 조금 늦게 그려질 수 있어 한 번 더 본다.
    const watchMain = () => {
      const area = target();
      if (area) {
        ro.observe(area);
        for (const child of area.children) ro.observe(child);
      }
      measure();
    };
    watchMain();
    const later = setTimeout(watchMain, 800);
    // 창 크기가 바뀌면 (본문 영역 크기가 그대로여도) 화면 안 자리를 다시 잡는다
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(later);
      ro.disconnect();
      window.removeEventListener("resize", measure);
      el.removeEventListener("pointerdown", onDown);
      body.style.removeProperty("--bgm-reserve");
    };
  }, [pathname, pos]);

  return (
    <div
      ref={box}
      className={cx(
        "pointer-events-none absolute z-40 flex flex-col items-end",
        // 놓을 수 없는 자리로 끌고 있으면 붉게 엷어진다
        "transition-opacity data-[drop=bad]:opacity-60 after:pointer-events-none after:absolute after:inset-0 after:hidden after:bg-danger/30 data-[drop=bad]:after:block",
        // 끌어 옮긴 자리는 위 측정에서 left·top 으로 준다
        !pos && "right-1 md:right-1.5",
        !pos && (belowHeader ? "top-[calc(6.5rem+4px)]" : "top-1 md:top-1.5"),
        !popupOn && tracks.length === 0 && "hidden",
      )}
    >
      {popupOn ? (
        <PopupBar onClose={closePopup} />
      ) : (
        // 곡이 없어도 오디오·유튜브 틀은 남겨 둔다 (화면 BGM 이 다시 올라오면 그대로 쓴다)
        <BgmDeck mode="float" tracks={tracks} source={source} label={label} from={resume} onPopup={openPopup} />
      )}
    </div>
  );
}

/** 팝업이 열려 있는 동안 사이트 창에 남는 막대 */
function PopupBar({ onClose }: { onClose: () => void }) {
  return (
    <div role="region" aria-label="BGM 플레이어" className={cx(PANEL, "pointer-events-auto max-w-[calc(100vw-1rem)]")}>
      <div data-bgm-drag className="flex h-6.5 cursor-move touch-none items-center">
        <span className="flex items-center gap-1 pr-1 pl-2 text-[11px] text-ink">
          <AudioLines aria-hidden className="size-3 shrink-0 animate-pulse" />
          팝업 창에서 재생 중
        </span>
        <IconButton small label="팝업 닫기" onClick={onClose}>
          <X aria-hidden className="size-3" />
        </IconButton>
      </div>
    </div>
  );
}

type DeckProps = BgmList & {
  /** float: 사이트 화면 위에 떠 있는 플레이어, popup: 팝업 창을 채우는 플레이어 */
  mode: "float" | "popup";
  /** 처음 걸 곡과 자리 (팝업을 열 때, 팝업을 닫고 돌아올 때 넘겨받는다) */
  from?: BgmHandoff | null;
  /** 팝업으로 띄운다 (사이트 창에서만). 팝업이 막히면 false */
  onPopup?: (state: BgmHandoff | null) => boolean;
  /** 지금 틀고 있는 곡과 자리를 읽는 함수를 여기에 둔다 (팝업이 닫힐 때 넘긴다) */
  report?: React.RefObject<(() => BgmHandoff | null) | null>;
};

/** 재생 목록을 트는 플레이어 본체 (사이트 창의 떠 있는 플레이어, 팝업 창 모두) */
export function BgmDeck({ mode, tracks, source, label, from, onPopup, report }: DeckProps) {
  const prefs = useSyncExternalStore(subscribeBgmPrefs, getBgmPrefs, getServerBgmPrefs);
  const floating = mode === "float";
  // 최소화는 떠 있는 플레이어에만 있다
  const minimized = floating && prefs.minimized;
  const [currentId, setCurrentId] = useState<number | null>(from?.id ?? null);
  const [playing, setPlaying] = useState(false);
  // 팝업 창에서는 목록·음량을 펼쳐 둔다
  const [expanded, setExpanded] = useState(!floating);
  const [videoShown, setVideoShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ytTitles, setYtTitles] = useState<Record<string, string>>({});

  const current = tracks.find((t) => t.id === currentId) ?? tracks[0] ?? null;
  const showVideo = !minimized && current?.kind === "youtube" && videoShown;

  const audio = useRef<HTMLAudioElement>(null);
  const ytHost = useRef<HTMLDivElement>(null);
  const yt = useRef<{
    player: YTPlayer | null;
    ready: boolean;
    videoId: string | null;
    want: { id: string; play: boolean; time: number } | null;
  }>({ player: null, ready: false, videoId: null, want: null });
  /** 지금 오디오·유튜브에 걸려 있는 곡 (화면의 목록이 바뀌어도 바뀌기 전 곡을 기억한다) */
  const loaded = useRef<BgmTrack | null>(null);
  // 플레이어 이벤트(한 번 만든 콜백)에서 최신 값을 읽는다
  const latest = useRef({ tracks, prefs, playing });
  useEffect(() => {
    latest.current = { tracks, prefs, playing };
  });

  // ---------- 재생 제어 (모바일 브라우저가 막지 않도록 누른 자리에서 바로 부른다) ----------

  /** 넘겨받은 자리. 그 곡을 처음 걸 때 그 자리부터 튼다 */
  const resumeAt = useRef(from ?? null);

  /** track 을 건다. play 면 튼다. time 초부터 (화면에서 돌아와 전체 BGM 을 이어 틀 때) */
  function start(track: BgmTrack, play: boolean, time = 0) {
    const r = resumeAt.current;
    resumeAt.current = null;
    if (r?.id === track.id && time === 0) time = r.time;
    loaded.current = track;
    setCurrentId(track.id);
    setError(null);
    const a = audio.current;
    if (track.kind === "file") {
      yt.current.player?.pauseVideo();
      if (!a) return;
      const url = bgmAudioUrl(track);
      if (a.dataset.src !== url || time > 0) {
        a.src = time > 0 ? `${url}#t=${time.toFixed(1)}` : url;
        a.dataset.src = url;
      }
      a.volume = latest.current.prefs.volume / 100;
      if (play) a.play().catch(() => setPlaying(false));
      else {
        a.pause();
        setPlaying(false);
      }
    } else {
      a?.pause();
      if (play) {
        // 영상이 보이는 동안에만 튼다
        if (floating && latest.current.prefs.minimized) setBgmPrefs({ minimized: false });
        setVideoShown(true);
      }
      playYoutube(track.youtubeId!, play, time);
      if (!play) setPlaying(false);
    }
  }

  function playYoutube(id: string, play: boolean, time = 0) {
    const s = yt.current;
    s.want = { id, play, time };
    if (s.player && s.ready) {
      if (s.videoId !== id || time > 0) {
        if (play) s.player.loadVideoById({ videoId: id, startSeconds: time });
        else s.player.cueVideoById({ videoId: id, startSeconds: time });
        s.videoId = id;
      } else if (play) s.player.playVideo();
      else s.player.pauseVideo();
      return;
    }
    if (s.player || !play) return; // 만드는 중이면 준비되면 want 를 따른다. 재생 전에는 만들지 않는다.
    const host = ytHost.current;
    if (!host) return;
    const iframe = createYouTubeIframe(id, true, time);
    host.replaceChildren(iframe);
    s.videoId = id;
    loadYouTubeApi()
      .then((YT) => {
        s.player = new YT.Player(iframe, {
          events: {
            onReady: (e) => {
              s.ready = true;
              e.target.setVolume(latest.current.prefs.volume);
              const want = s.want;
              if (want && want.id !== s.videoId) playYoutube(want.id, want.play, want.time);
              else if (want?.play === false) e.target.pauseVideo();
            },
            onStateChange: (e) => onYoutubeState(e.data, e.target),
            onError: (e) => onMediaError(youTubeErrorMessage(e.data), "youtube"),
          },
        });
      })
      .catch(() => {
        host.replaceChildren();
        s.videoId = null;
        onMediaError("유튜브 플레이어를 불러오지 못했습니다.", "youtube");
      });
  }

  function onYoutubeState(state: number, player: YTPlayer) {
    if (loaded.current?.kind !== "youtube") return;
    if (state === YT_STATE.PLAYING || state === YT_STATE.CUED) {
      const d = player.getVideoData?.();
      if (d?.video_id && d.title) setYtTitles((m) => (m[d.video_id!] === d.title ? m : { ...m, [d.video_id!]: d.title! }));
    }
    if (state === YT_STATE.PLAYING) {
      setPlaying(true);
      setError(null);
    } else if (state === YT_STATE.PAUSED) setPlaying(false);
    else if (state === YT_STATE.ENDED) onEnded();
  }

  function onEnded() {
    const cur = loaded.current;
    if (!cur) return;
    if (latest.current.prefs.repeat === "one") restart(cur);
    else step(1, true);
  }

  function restart(track: BgmTrack) {
    if (track.kind === "file") {
      const a = audio.current;
      if (!a) return;
      a.currentTime = 0;
      a.play().catch(() => setPlaying(false));
    } else {
      yt.current.player?.seekTo(0, true);
      yt.current.player?.playVideo();
    }
  }

  function step(dir: 1 | -1, play: boolean) {
    const list = latest.current.tracks;
    const cur = loaded.current;
    if (list.length === 0) return;
    const i = cur ? list.findIndex((t) => t.id === cur.id) : -1;
    const next = list[(i + dir + list.length) % list.length];
    if (cur && next.id === cur.id) {
      if (play) restart(next);
    } else start(next, play);
  }

  function onMediaError(message: string, kind: BgmTrack["kind"]) {
    if (loaded.current?.kind !== kind) return;
    setError(message);
    setPlaying(false);
    // 다른 곡이 있으면 잠시 뒤 다음 곡으로 넘어간다
    if (latest.current.tracks.length > 1) {
      const failed = loaded.current?.id;
      setTimeout(() => {
        if (loaded.current?.id === failed) step(1, true);
      }, 2000);
    }
  }

  /** 걸려 있는 곡의 재생 위치 (초) */
  function position(track: BgmTrack) {
    if (track.kind === "file") return audio.current?.currentTime ?? 0;
    return yt.current.player?.getCurrentTime?.() ?? 0;
  }

  /** 지금 걸려 있는 (없으면 고른) 곡과 자리 */
  function snapshot(): BgmHandoff | null {
    const cur = loaded.current ?? current;
    if (!cur) return null;
    return { id: cur.id, time: loaded.current ? position(loaded.current) : (resumeAt.current?.time ?? 0), play: playing };
  }
  useEffect(() => {
    if (report) report.current = snapshot;
  });

  function popup() {
    // 팝업으로 넘기면 이 플레이어는 사라지며 멈춘다
    if (!onPopup?.(snapshot())) setError("팝업이 막혔습니다. 주소창에서 이 사이트의 팝업을 허용해 주세요.");
  }

  function stopAll() {
    audio.current?.pause();
    yt.current.player?.pauseVideo();
    loaded.current = null;
    setPlaying(false);
  }

  function toggle() {
    if (!current) return;
    if (playing) {
      if (current.kind === "file") audio.current?.pause();
      else yt.current.player?.pauseVideo();
      setPlaying(false);
    } else start(current, true);
  }

  function setVolume(v: number) {
    setBgmPrefs({ volume: v });
    if (audio.current) audio.current.volume = v / 100;
    yt.current.player?.setVolume(v);
  }

  function minimize() {
    // 유튜브는 플레이어가 보일 때만 재생한다: 접으면 멈춘다
    if (current?.kind === "youtube" && playing) {
      yt.current.player?.pauseVideo();
      setPlaying(false);
    }
    setExpanded(false);
    setBgmPrefs({ minimized: true });
  }

  // 넘겨받은 자리가 "틀던 중"이면 바로 이어 튼다 (아래 목록 효과보다 먼저 건다)
  useEffect(() => {
    const r = resumeAt.current;
    const track = r?.play && tracks.find((t) => t.id === r.id);
    if (track) start(track, true, r.time);
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- 목록이 바뀔 때 (전체 BGM ↔ 로그·캐릭터 BGM, 곡 지우기) ----------
  // 걸려 있던 곡이 새 목록에 없으면 새 목록으로 갈아 건다. 틀고 있었으면 이어서 튼다.
  // 전체 BGM 을 떠날 때 곡과 위치를 기억해 두었다가, 돌아오면 그 자리부터 다시 튼다.
  const siteResume = useRef<{ id: number; time: number; play: boolean } | null>(null);
  const prevSource = useRef(source);
  const listKey = `${source}|${tracks.map((t) => t.id).join(",")}`;
  useEffect(() => {
    const from = prevSource.current;
    prevSource.current = source;
    const cur = loaded.current;
    const list = latest.current.tracks;
    const wasPlaying = latest.current.playing;
    if (cur && list.some((t) => t.id === cur.id)) return;

    if (from === SITE && source !== SITE && cur) siteResume.current = { id: cur.id, time: position(cur), play: wasPlaying };
    let target = list[0];
    let time = 0;
    let play = wasPlaying;
    if (source === SITE && siteResume.current) {
      const r = siteResume.current;
      siteResume.current = null;
      const back = list.find((t) => t.id === r.id);
      if (back) {
        target = back;
        time = r.time;
      }
      // 화면 BGM 을 틀고 있었거나, 들어가기 전에 전체 BGM 을 틀고 있었으면 다시 튼다
      play = wasPlaying || r.play;
    }
    if (!target) return stopAll();
    // 아직 아무것도 안 걸었으면 보여 주기만 한다: 고른 곡이 새 목록에 있으면 그대로, 없으면 새 목록 첫 곡
    if (!cur && !play) return setCurrentId((id) => (id !== null && list.some((t) => t.id === id) ? id : null));
    start(target, play, time);
    // 목록이 바뀔 때만 (start 등은 늘 최신 ref 를 읽는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);

  // 사이트를 떠날 때 플레이어를 정리한다
  useEffect(() => {
    const s = yt.current;
    const a = audio.current;
    return () => {
      a?.pause(); // 팝업으로 넘길 때도 여기서 멈춘다
      s.player?.destroy();
      s.player = null;
      s.ready = false;
    };
  }, []);

  const titleOf = (t: BgmTrack) =>
    t.title || (t.youtubeId && ytTitles[t.youtubeId]) || (t.kind === "youtube" ? "YouTube" : "제목 없음");
  const title = current ? titleOf(current) : "";
  const wide = showVideo || expanded || !floating;

  return (
    <>
      {/* 파일 곡 재생용. 화면에는 안 보인다. */}
      <audio
        ref={audio}
        preload="none"
        onPlay={() => loaded.current?.kind === "file" && setPlaying(true)}
        onPause={() => loaded.current?.kind === "file" && setPlaying(false)}
        onEnded={onEnded}
        onError={() => audio.current?.dataset.src && onMediaError("오디오 파일을 재생하지 못했습니다.", "file")}
      />

      {minimized && (
        <button
          type="button"
          data-bgm-drag
          onClick={() => setBgmPrefs({ minimized: false })}
          aria-label={`BGM 펼치기${playing ? ` (재생 중: ${title})` : ""}`}
          title={playing ? title : "BGM"}
          className={cx(PANEL, "pointer-events-auto flex size-6.5 touch-none items-center justify-center hover:bg-ink hover:text-paper")}
        >
          <AudioLines aria-hidden className={cx("size-3.5", playing && "animate-pulse")} />
        </button>
      )}
      {/* 최소화해도 유튜브 플레이어가 사라지지 않도록 틀은 남겨 두고 숨기기만 한다 */}
      <div
        role="region"
        aria-label="BGM 플레이어"
        className={cx(
          floating ? cx(PANEL, "pointer-events-auto max-w-[calc(100vw-1rem)]", wide && "w-[356px]") : "w-full",
          minimized && "hidden",
        )}
      >
          {/* 한 줄 막대: 재생 / 제목 / 다음 / 팝업 / 목록 / 최소화. 떠 있는 플레이어는 막대를 끌어 옮긴다. */}
          <div
            data-bgm-drag={floating || undefined}
            className={cx("flex h-6.5 items-center", floating ? "cursor-move touch-none" : "h-9 border-b border-line-soft px-1")}
          >
            <IconButton small label={playing ? "일시정지" : "재생"} onClick={toggle}>
              {playing ? <Pause aria-hidden className="size-3" /> : <Play aria-hidden className="size-3" />}
            </IconButton>
            <button
              type="button"
              onClick={() => setExpanded((x) => !x)}
              title={title}
              className={cx(
                "flex min-w-0 items-center gap-1 px-0.5 text-left text-[11px] text-ink",
                wide ? "flex-1" : "max-w-[6.5rem] md:max-w-[9rem]",
              )}
            >
              <AudioLines aria-hidden className={cx("size-3 shrink-0 text-muted", playing && "animate-pulse text-ink")} />
              <span className="truncate">{title}</span>
            </button>
            {tracks.length > 1 && (
              <IconButton small label="다음 곡" onClick={() => step(1, playing)}>
                <SkipForward aria-hidden className="size-3" />
              </IconButton>
            )}
            {floating && onPopup && (
              <IconButton small label="팝업 창으로 띄우기" onClick={popup}>
                <ExternalLink aria-hidden className="size-3" />
              </IconButton>
            )}
            {floating && (
              <>
                <IconButton small label={expanded ? "목록 닫기" : "목록·음량"} pressed={expanded} onClick={() => setExpanded((x) => !x)}>
                  {expanded ? <ChevronDown aria-hidden className="size-3" /> : <ListMusic aria-hidden className="size-3" />}
                </IconButton>
                <IconButton small label="최소화" onClick={minimize}>
                  <Minimize2 aria-hidden className="size-3" />
                </IconButton>
              </>
            )}
          </div>

          {/* 유튜브 플레이어. 한 번 만든 뒤에는 그대로 두고 영상만 바꾼다. 다른 곡일 때는 멈춘 채 숨긴다. */}
          {/* 팝업 창에서는 창 폭에 맞춰 16:9 로 키운다 (약관상 200px 아래로는 줄이지 않는다) */}
          <div className={cx("w-full bg-black", floating ? "h-[200px]" : "aspect-video min-h-[200px]", !showVideo && "hidden")}>
            <div ref={ytHost} className="size-full" />
          </div>

          {error && <p className="border-t border-line-soft px-3 py-2 text-[11px] text-danger">{error}</p>}

          {expanded && (
            <div className="border-t border-line-soft">
              <div className="flex items-center gap-1 px-0.5 py-1">
                <IconButton label="이전 곡" onClick={() => step(-1, playing)} disabled={tracks.length < 2}>
                  <SkipBack aria-hidden className="size-3.5" />
                </IconButton>
                <IconButton
                  label={prefs.repeat === "one" ? "한 곡 반복 (누르면 전체 반복)" : "전체 반복 (누르면 한 곡 반복)"}
                  pressed={prefs.repeat === "one"}
                  onClick={() => setBgmPrefs({ repeat: prefs.repeat === "one" ? "all" : "one" })}
                >
                  {prefs.repeat === "one" ? <Repeat1 aria-hidden className="size-3.5" /> : <Repeat aria-hidden className="size-3.5" />}
                </IconButton>
                <IconButton
                  label={prefs.volume === 0 ? "소리 켜기" : "음소거"}
                  onClick={() => setVolume(prefs.volume === 0 ? 40 : 0)}
                  className="ml-auto"
                >
                  {prefs.volume === 0 ? <VolumeX aria-hidden className="size-3.5" /> : <Volume2 aria-hidden className="size-3.5" />}
                </IconButton>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={prefs.volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="음량"
                  className="mr-3 w-28 accent-ink"
                />
              </div>
              {/* 지금 틀고 있는 목록 (전체 / 로그 / 캐릭터) */}
              <p className="label-caps border-t border-line-soft px-3 pt-2 text-[9px] text-muted">{label}</p>
              <ol className="thin-scroll max-h-60 overflow-y-auto py-1">
                {tracks.map((t, i) => {
                  const isCurrent = t.id === current?.id;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => (isCurrent ? toggle() : start(t, true))}
                        aria-current={isCurrent ? "true" : undefined}
                        className={cx(
                          "flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs transition-colors hover:bg-wash",
                          isCurrent ? "text-ink" : "text-muted",
                        )}
                      >
                        <span className="w-4 shrink-0 text-right text-[10px] tabular-nums">
                          {isCurrent && playing ? <AudioLines aria-hidden className="ml-auto size-3 animate-pulse" /> : i + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{titleOf(t)}</span>
                        {t.kind === "youtube" && <span className="shrink-0 text-[10px] text-muted">YouTube</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
      </div>
    </>
  );
}

/** 팝업이 살아 있는지 물어보는 간격 (ms) */
const POPUP_CHECK_MS = 3000;

/** 본문 스크롤바와 플레이어 사이 간격 (px) */
const SCROLLBAR_GAP = 4;

/** 기본 자리(오른쪽 위)에서 이만큼(px) 안에 놓으면 기본 자리로 돌아간다 */
const SNAP_HOME = 24;

/** 화면 밖으로 이만큼(px)까지 걸친 것은 놓을 수 있다 (놓으면 안으로 당긴다). 그보다 더 나가면 놓을 수 없다. */
const DROP_SLACK = 24;

/** 사이트 전체 BGM 을 가리키는 목록 이름 */
const SITE = "site";

const PANEL = "border border-line bg-paper/90 text-ink shadow-[0_10px_30px_-12px_rgb(0_0_0/0.3)] backdrop-blur-md";

function IconButton({
  label,
  pressed,
  small,
  className,
  children,
  ...props
}: {
  label: string;
  pressed?: boolean;
  /** 한 줄 막대용 (26px) */
  small?: boolean;
  children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cx(
        "flex shrink-0 items-center justify-center transition-colors hover:text-ink disabled:opacity-30",
        small ? "size-6.5" : "size-8",
        pressed ? "text-ink" : "text-ink-soft",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
