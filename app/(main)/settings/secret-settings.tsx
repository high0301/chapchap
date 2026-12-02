"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/app/components/field";
import { saveSecretPosts } from "./site-actions";

/** 비밀글 기능 (공용). 켜야 글쓰기/수정 화면에 비밀글 칸이 보인다. 누르면 바로 저장된다. */
export function SecretSettings({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Secret Posts</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        켜 두면 Log·Archive·World·Gallery·Documents 의 글쓰기/수정 화면에 비밀글 칸이 나타납니다. 꺼도 이미 비밀글로 둔 글은 그대로
        비밀글로 남습니다.
      </p>
      <label className="mt-6 flex w-fit cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          checked={enabled}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            setEnabled(next);
            setError(undefined);
            start(async () => {
              const r = await saveSecretPosts(next);
              if (r.error) {
                setError(r.error);
                setEnabled(!next);
              }
            });
          }}
          className="size-4 accent-ink"
        />
        비밀글 기능 사용
      </label>
      <FormError className="mt-2">{error}</FormError>
    </section>
  );
}
