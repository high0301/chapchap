"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/app/components/field";
import { setPublicSite } from "./site-actions";

const OPTIONS = [
  { value: false, label: "비공개", text: "회원으로 로그인하거나 방문자 코드를 입력해야만 들어올 수 있습니다." },
  {
    value: true,
    label: "공개",
    text: "로그인이나 방문자 코드 없이도 누구나 들어와 읽을 수 있습니다. 방문자와 같은 권한이라 아래 Visitor 에서 열어 둔 메뉴만 보입니다. 회원은 메뉴 버튼(데스크톱은 왼쪽 아래, 모바일은 오른쪽 위)의 Login 으로 로그인합니다.",
  },
] as const;

/** 사이트 공개 여부 (공용). 고르면 바로 저장된다. */
export function PublicSiteSettings({ initial }: { initial: boolean }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const choose = (next: boolean) => {
    if (next === value || pending) return;
    const prev = value;
    setValue(next);
    setError(undefined);
    start(async () => {
      const r = await setPublicSite(next);
      if (r.error) {
        setError(r.error);
        setValue(prev);
      }
    });
  };

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Public Site</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        사이트를 누구에게 보여 줄지 고릅니다. 공개에서 비공개로 바꾸면 코드 없이 들어와 있던 사람은 바로 끊깁니다.
      </p>
      <div role="radiogroup" aria-label="사이트 공개 여부" className="mt-6 flex flex-col gap-3">
        {OPTIONS.map((o) => (
          // 저장 중에도 흐리게 하거나 막지 않는다 (금방 끝나서 깜빡이기만 한다). 저장 중 클릭은 choose 가 무시한다.
          <label key={o.label} className="flex w-fit cursor-pointer items-start gap-2 text-[13px]">
            <input
              type="radio"
              name="public-site"
              checked={value === o.value}
              onChange={() => choose(o.value)}
              className="mt-0.5 size-4 shrink-0 accent-ink"
            />
            <span>
              {o.label}
              <span className="mt-1 block text-xs leading-relaxed text-muted">{o.text}</span>
            </span>
          </label>
        ))}
      </div>
      <FormError className="mt-2">{error}</FormError>
    </section>
  );
}
