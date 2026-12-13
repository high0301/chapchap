/**
 * 유튜브 IFrame Player API (공식 임베드 플레이어) 를 쓰기 위한 최소한의 정의와 로더.
 * https://developers.google.com/youtube/iframe_api_reference
 *
 * 약관(YouTube API Services Terms / Developer Policies)에 맞추어:
 * - 영상은 유튜브가 주는 플레이어 그대로 튼다. 플레이어를 가리거나 숨긴 채 소리만 틀지 않는다 (200×200 이상으로 보인다).
 * - 영상·소리를 내려받거나 따로 저장하지 않는다. 저장하는 것은 영상 ID 뿐이다.
 * - 개인정보 보호 모드(youtube-nocookie.com)로 연다.
 * - 저절로 재생하지 않는다. 보는 사람이 재생을 누른 뒤에만 튼다.
 */

export const YT_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

export type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
  getCurrentTime?(): number;
  setVolume(volume: number): void;
  getPlayerState(): number;
  destroy(): void;
  /** 문서에는 없지만 플레이어가 주는 값. 제목을 보여 줄 때만 쓰고, 없을 수도 있다고 보고 다룬다. */
  getVideoData?(): { title?: string; video_id?: string } | undefined;
};

type YTEvent<T = unknown> = { target: YTPlayer; data: T };

type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      events?: {
        onReady?: (e: YTEvent) => void;
        onStateChange?: (e: YTEvent<number>) => void;
        onError?: (e: YTEvent<number>) => void;
      };
    },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<YTNamespace> | null = null;

export function loadYouTubeApi() {
  api ??= new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      api = null; // 다음에 다시 시도한다
      script.remove();
      reject(new Error("YouTube API 를 불러오지 못했습니다."));
    };
    document.head.appendChild(script);
  });
  return api;
}

/**
 * 플레이어 iframe 을 직접 만든다. 사이트가 Referrer-Policy: same-origin 이라 그대로 두면 유튜브가 출처를 몰라
 * 재생을 막으므로(오류 153), iframe 에만 출처를 넘기는 referrerpolicy 를 붙인다.
 */
export function createYouTubeIframe(videoId: string, autoplay: boolean, startSeconds = 0) {
  const params = new URLSearchParams({
    enablejsapi: "1",
    origin: location.origin,
    playsinline: "1",
    rel: "0",
    ...(autoplay ? { autoplay: "1" } : {}),
    ...(startSeconds >= 1 ? { start: String(Math.floor(startSeconds)) } : {}),
  });
  const iframe = document.createElement("iframe");
  iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
  iframe.title = "YouTube 동영상 플레이어";
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  iframe.allowFullscreen = true;
  iframe.className = "size-full";
  return iframe;
}

/** onError 코드 → 안내 문구 */
export function youTubeErrorMessage(code: number) {
  if (code === 101 || code === 150) return "이 영상은 다른 사이트에서 재생할 수 없게 막혀 있습니다.";
  if (code === 100) return "영상을 찾을 수 없습니다 (삭제·비공개).";
  if (code === 153) return "유튜브가 이 사이트의 재생 요청을 거절했습니다.";
  return "유튜브 영상을 재생하지 못했습니다.";
}
