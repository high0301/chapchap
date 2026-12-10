/**
 * 로그 글쓰기 전송 키: Ctrl(⌘)+Enter(기본) / Enter.
 * Enter 로 고르면 줄바꿈은 Shift+Enter. Ctrl+Enter 는 어느 쪽이든 늘 보낸다.
 * 계정마다 저장하고(users.send_key_pc / send_key_mobile), PC 와 모바일(터치 기기)을 따로 고른다.
 * 서버·클라이언트 양쪽에서 쓰는 부분만 여기 둔다. DB 읽기·쓰기는 send-key-server.ts.
 */

import type { KeyboardEvent } from "react";

export type SendKey = "ctrl-enter" | "enter";
export type SendKeys = { pc: SendKey; mobile: SendKey };
export type SendKeyDevice = keyof SendKeys;

export const DEFAULT_SEND_KEYS: SendKeys = { pc: "ctrl-enter", mobile: "ctrl-enter" };

export function isSendKeyValue(v: unknown): v is SendKey {
  return v === "ctrl-enter" || v === "enter";
}

/** 마우스 없이 터치로만 쓰는 기기(휴대폰·태블릿)를 모바일로 본다. */
const MOBILE_QUERY = "(hover: none) and (pointer: coarse)";

export function getInputDevice(): SendKeyDevice {
  return typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches ? "mobile" : "pc";
}

/** useSyncExternalStore 용 (태블릿에 키보드를 붙이는 식으로 바뀔 수 있다) */
export function subscribeInputDevice(listener: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

/** 이 키 입력이 전송이어야 하는지. 한글 조합 중의 Enter 는 글자 확정이라 보내지 않는다. */
export function isSendKey(e: KeyboardEvent, mode: SendKey) {
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return false;
  if (e.ctrlKey || e.metaKey) return true;
  return mode === "enter" && !e.shiftKey && !e.altKey;
}
