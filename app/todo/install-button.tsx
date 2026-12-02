"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type InstallPromptEvent = Event & { prompt: () => Promise<void> };

/** 안내 문구 종류. android-app: 설치한 이 사이트 앱 안, ios: Safari, ios-app: 설치한 이 사이트 앱 안 (iOS) */
type Guide = "android-app" | "ios" | "ios-app" | null;

const noSubscribe = () => () => {};

// 투두만 여는 아이콘(투두 manifest 의 start_url, 이 사이트 앱 바로가기)으로 열렸으면 ?from= 이 붙어 온다.
// 안에서 다른 화면을 다녀와도 기억하도록 이 탭 동안 남겨 둔다.
const OWN_APP_KEY = "todo-own-app";

function openedAsTodoApp() {
  try {
    if (new URLSearchParams(location.search).has("from")) sessionStorage.setItem(OWN_APP_KEY, "1");
    return sessionStorage.getItem(OWN_APP_KEY) === "1";
  } catch {
    return new URLSearchParams(location.search).has("from");
  }
}

function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

// iPadOS 는 데스크톱 Safari 로 자신을 알려서 터치 지원 여부로 가린다.
function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function currentGuide(): Guide {
  const standalone = isStandalone();
  if (standalone && openedAsTodoApp()) return null; // 이미 투두 아이콘으로 열려 있다
  if (isIos()) return standalone ? "ios-app" : "ios";
  // 설치한 이 사이트 앱 안에서는 Chrome 이 설치 창을 주지 않는다 (이 사이트 앱 범위가 /todo 를 덮는다).
  if (standalone && /Android/i.test(navigator.userAgent)) return "android-app";
  return null;
}

const B = ({ children }: { children: React.ReactNode }) => <b className="font-semibold text-ink">{children}</b>;

const GUIDES: Record<Exclude<Guide, null>, React.ReactNode> = {
  "android-app": (
    <>
      홈 화면의 <B>이 사이트 아이콘을 길게 누르면</B> <B>할 일</B> 바로가기가 보입니다. 그걸 길게 눌러 홈 화면으로 끌어다 놓으면
      투두만 바로 열리는 아이콘이 생깁니다. 안 보이면 앱을 한 번 닫았다 열고 잠시 뒤 다시 해 보세요.
    </>
  ),
  ios: (
    <>
      Safari 아래쪽 <B>공유 버튼</B>을 누르고 <B>홈 화면에 추가</B>를 고르면 투두만 바로 열리는 아이콘이 생깁니다.
    </>
  ),
  "ios-app": (
    <>
      앱 안에서는 추가할 수 없습니다. <B>Safari</B>로 이 사이트의 투두 화면을 열고 <B>공유 버튼 → 홈 화면에 추가</B>를
      고르세요.
    </>
  ),
};

/**
 * 투두만 따로 여는 홈 화면 아이콘을 추가하는 버튼.
 * Chrome(안드로이드 등)은 설치 창을 바로 띄우고, 웹에서 대신 추가할 수 없는 곳(iOS, 설치한 이 사이트 앱 안)은 방법을 안내한다.
 * 이미 투두 아이콘으로 열려 있거나 둘 다 안 되는 브라우저면 보이지 않는다.
 */
export function InstallButton() {
  const guide = useSyncExternalStore(noSubscribe, currentGuide, () => null);
  const [canPrompt, setCanPrompt] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const deferred = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferred.current = e as InstallPromptEvent;
      setCanPrompt(true);
    };
    const onInstalled = () => {
      deferred.current = null;
      setCanPrompt(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    const e = deferred.current;
    if (!e) return;
    await e.prompt();
    // 설치 창은 한 번만 띄울 수 있다. 닫았으면 다음에 브라우저가 다시 알려 줄 때 버튼이 돌아온다.
    deferred.current = null;
    setCanPrompt(false);
  }

  if (!canPrompt && !guide) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={canPrompt ? install : () => setGuideOpen((o) => !o)}
        aria-expanded={canPrompt ? undefined : guideOpen}
        className="label-caps text-[10px] whitespace-nowrap text-muted hover:text-ink"
      >
        + 홈 화면에 추가
      </button>
      {guideOpen && guide && (
        <p
          role="status"
          className="absolute top-full right-0 z-20 mt-2 w-60 box-pop bg-paper px-3 py-2.5 text-xs leading-relaxed text-ink-soft"
        >
          {GUIDES[guide]}
        </p>
      )}
    </div>
  );
}
