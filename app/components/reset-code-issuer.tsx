"use client";

import { useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { FormError } from "@/app/components/field";
import { CodeBox } from "@/app/components/recovery-code";
import { issueResetCode } from "@/app/recovery-actions";

export type ResetTarget = { id: number; username: string; displayName: string };

/** 회원마다 "재설정 코드 만들기" 버튼. Settings(다른 회원)와 super 계정의 복구 화면에서 함께 쓴다. */
export function ResetCodeIssuer({ users }: { users: ResetTarget[] }) {
  const [codes, setCodes] = useState<Record<number, string>>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-6">
      {users.map((u) => (
        <div key={u.id} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-ink">
              {u.displayName} <span className="text-muted">({u.username})</span>
            </span>
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(undefined);
                  const r = await issueResetCode(u.id);
                  if (r.code) setCodes((c) => ({ ...c, [u.id]: r.code! }));
                  else setError(r.error);
                })
              }
              className="px-3"
            >
              재설정 코드 만들기
            </Button>
          </div>
          {codes[u.id] && (
            <>
              <CodeBox code={codes[u.id]} />
              <p className="text-xs leading-relaxed text-muted">
                {u.displayName} 님에게 전해 주세요. 로그인 화면 → 비밀번호 재설정에서 아이디 <b>{u.username}</b> 와 이 코드로 새
                비밀번호를 정할 수 있습니다. 1시간 동안 한 번만 쓸 수 있습니다.
              </p>
            </>
          )}
        </div>
      ))}
      <FormError>{error}</FormError>
    </div>
  );
}
