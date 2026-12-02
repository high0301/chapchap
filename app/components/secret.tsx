"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { unlockSecret } from "@/app/secret-actions";
import type { SecretKind } from "@/lib/secret-shared";
import { Button, ButtonLink } from "./button";
import { FieldHint, FieldLabel, FormError } from "./field";

/** 제목 앞에 붙는 자물쇠 표시 */
export function LockMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-label="비밀글" role="img" className={`inline-block size-[0.9em] align-[-0.1em] ${className ?? ""}`}>
      <path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="3" y="7" width="10" height="7.5" rx="1" fill="currentColor" />
    </svg>
  );
}

/**
 * 읽을 수 없는 비밀글 자리. 비밀번호가 걸린 글이면 비밀번호로 열 수 있다.
 * compact: 목록 칸 안에 들어갈 때 (갤러리 카드). backHref 가 없으면 목록 버튼을 그리지 않는다.
 */
export function SecretGate({
  kind,
  id,
  hasPassword,
  backHref,
  compact,
}: {
  kind: SecretKind;
  id: number;
  hasPassword: boolean;
  backHref?: string;
  compact?: boolean;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <div className={`mx-auto flex max-w-sm flex-col items-center text-center ${compact ? "px-3 py-8" : "py-24"}`}>
      <LockMark className={compact ? "size-4 text-muted" : "size-6 text-muted"} />
      <p className={compact ? "mt-2 text-[13px]" : "mt-4 text-sm"}>비밀글입니다.</p>
      {hasPassword ? (
        <form
          className={`flex w-full flex-col gap-3 ${compact ? "mt-3" : "mt-6"}`}
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            start(async () => {
              const r = await unlockSecret(kind, id, password);
              if (r.error) setError(r.error);
            });
          }}
        >
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={100}
            required
            autoFocus={!compact}
            aria-label="비밀번호"
            placeholder="비밀번호"
            className="field text-center"
          />
          <Button type="submit" variant="solid" size={compact ? "sm" : undefined} disabled={pending || !password}>
            {pending ? "확인 중…" : "열기"}
          </Button>
          <FormError>{error}</FormError>
        </form>
      ) : (
        <p className="mt-1 text-xs text-muted">사이트 관리자만 볼 수 있습니다.</p>
      )}
      {backHref && (
        <ButtonLink href={backHref} variant="subtle" size="md" className="mt-6">
          목록
        </ButtonLink>
      )}
    </div>
  );
}

export type SecretInput = { secret: boolean; password: string; clear: boolean };

/**
 * Settings 에서 비밀글 기능을 켰는지. 글쓰기/수정 페이지가 서버에서 읽어 이 Provider 로 내려 준다.
 * 꺼져 있으면 SecretFields 가 아무것도 그리지 않는다 (서버도 비밀글 값을 바꾸지 않는다).
 */
const SecretEnabledContext = createContext(false);

export function SecretEnabledProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <SecretEnabledContext value={value}>{children}</SecretEnabledContext>;
}

/**
 * 글쓰기/수정 폼의 비밀글 칸. 체크하면 (선택) 비밀번호 입력칸이 나온다.
 * <form> 안에서는 secret · secretPassword · secretPasswordClear 이름으로 보내고, onChange 로 값을 받아 쓸 수도 있다.
 */
export function SecretFields(props: {
  initialSecret?: boolean;
  hasPassword?: boolean;
  onChange?: (v: SecretInput) => void;
  className?: string;
}) {
  return useContext(SecretEnabledContext) ? <SecretFieldsInner {...props} /> : null;
}

function SecretFieldsInner({
  initialSecret = false,
  hasPassword = false,
  onChange,
  className,
}: {
  initialSecret?: boolean;
  hasPassword?: boolean;
  onChange?: (v: SecretInput) => void;
  className?: string;
}) {
  const [v, setV] = useState<SecretInput>({ secret: initialSecret, password: "", clear: false });
  const { secret, clear } = v;
  const update = (patch: Partial<SecretInput>) => {
    const next = { ...v, ...patch };
    setV(next);
    onChange?.(next);
  };
  return (
    <div className={className}>
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" name="secret" checked={secret} onChange={(e) => update({ secret: e.target.checked })} className="accent-ink" />
        <LockMark />
        비밀글
      </label>
      {secret && (
        <div className="mt-3 max-w-xs">
          <FieldLabel>비밀번호 (선택)</FieldLabel>
          <input
            type="password"
            name="secretPassword"
            value={v.password}
            onChange={(e) => update({ password: e.target.value })}
            maxLength={100}
            autoComplete="new-password"
            disabled={clear}
            placeholder={hasPassword ? "바꿀 때만 입력" : ""}
            className="field mt-1"
          />
          <FieldHint>
            사이트 관리자는 항상 볼 수 있습니다. 비밀번호를 정하면 방문자도 비밀번호로 열람할 수 있습니다.
          </FieldHint>
          {hasPassword && (
            <label className="mt-2 flex w-fit cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                name="secretPasswordClear"
                checked={clear}
                onChange={(e) => update({ clear: e.target.checked })}
                className="accent-ink"
              />
              비밀번호 없애기
            </label>
          )}
        </div>
      )}
    </div>
  );
}
