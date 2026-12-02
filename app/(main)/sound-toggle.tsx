"use client";

import { useSyncExternalStore } from "react";
import { StatusDot } from "@/app/components/status-dot";
import { isSoundOn, setSoundOn, subscribeSound } from "@/lib/sfx";

/** 효과음 켜기/끄기. 알림 버튼과 같은 모양으로 사이드바 아래에 놓인다. */
export function SoundToggle() {
  // 서버에선 저장값을 모르므로 켜짐으로 그렸다가, 브라우저에서 저장값으로 맞춘다.
  const on = useSyncExternalStore(subscribeSound, isSoundOn, () => true);
  const label = on ? "Sound On" : "Sound Off";

  return (
    <button
      type="button"
      onClick={() => setSoundOn(!on)}
      aria-pressed={on}
      aria-label={label}
      title={on ? "효과음 끄기" : "효과음 켜기"}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap transition-colors hover:bg-secondary ${on ? "text-ink" : "text-muted hover:text-ink"}`}
    >
      <StatusDot state={on ? "on" : "off"} />
      <span>{label}</span>
    </button>
  );
}
