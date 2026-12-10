"use client";

import { useState, useTransition } from "react";
import { cx } from "@/lib/cx";
import type { SendKey, SendKeyDevice, SendKeys } from "@/lib/send-key";
import { setSendKey } from "./send-key-actions";

const OPTIONS: { key: SendKey; label: string; hint: string }[] = [
  { key: "ctrl-enter", label: "Ctrl + Enter", hint: "Enter 는 줄바꿈" },
  { key: "enter", label: "Enter", hint: "줄바꿈은 Shift + Enter" },
];

const DEVICES: { device: SendKeyDevice; label: string }[] = [
  { device: "pc", label: "PC" },
  { device: "mobile", label: "모바일" },
];

/** 개인 설정: 로그 글쓰기 전송 키. 계정에 저장하고, PC 와 모바일을 따로 고른다. */
export function SendKeySettings({ initial }: { initial: SendKeys }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function choose(device: SendKeyDevice, key: SendKey) {
    if (value[device] === key) return;
    const prev = value;
    setValue({ ...value, [device]: key });
    setError(undefined);
    start(async () => {
      const res = await setSendKey(device, key).catch(() => ({ error: "저장하지 못했습니다." }));
      if (res.error) {
        setValue(prev);
        setError(res.error);
      }
    });
  }

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Log Send Key</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        로그 글쓰기에서 글을 보내는 키입니다. Ctrl + Enter 는 어느 쪽이든 늘 보냅니다. 터치로 쓰는 휴대폰·태블릿은 모바일
        설정을 따릅니다.
      </p>
      <div className="mt-6 flex flex-col gap-4">
        {DEVICES.map(({ device, label }) => (
          <div key={device} className="flex items-center gap-4">
            <span className="label-caps w-14 text-[11px] text-muted">{label}</span>
            <div role="radiogroup" aria-label={`${label} 전송 키`} className="flex w-fit border border-line-soft text-xs">
              {OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={value[device] === o.key}
                  disabled={pending}
                  onClick={() => choose(device, o.key)}
                  className={cx(
                    "flex flex-col items-start gap-0.5 px-4 py-2 text-left transition-colors",
                    value[device] === o.key ? "bg-ink text-paper" : "text-muted hover:text-ink",
                  )}
                >
                  <span>{o.label}</span>
                  <span className="text-[10px] opacity-70">{o.hint}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="mt-3 text-xs text-danger">{error}</p>}
    </section>
  );
}
