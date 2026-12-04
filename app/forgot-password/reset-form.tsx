"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/app/components/button";
import { FormError, TextField } from "@/app/components/field";
import { RecoveryCodeNotice } from "@/app/components/recovery-code";
import { resetPassword, type ResetState } from "../actions";

/**
 * loggedIn: 이미 로그인한 사람이면 홈으로 보낸다.
 * 완료 뒤 로그인 쿠키가 심어져 화면이 다시 그려져도 이 컴포넌트가 그대로 남아 복구 코드를 보여 줄 수 있도록, 페이지가 아니라 여기서 보낸다.
 */
export function ResetForm({ loggedIn }: { loggedIn: boolean }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, {});
  const leave = loggedIn && !state.recoveryCode;
  useEffect(() => {
    if (leave) location.replace("/home");
  }, [leave]);

  if (state.recoveryCode) return <RecoveryCodeNotice code={state.recoveryCode} />;
  if (leave) return null;

  return (
    <form action={action} className="flex flex-col gap-7">
      <TextField
        label="ID"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state.username}
        required
      />
      <TextField
        label="복구 코드 또는 재설정 코드"
        hint="내 복구 코드, 또는 다른 회원이 Settings 에서 만들어 준 재설정 코드"
        name="code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        required
      />
      <TextField
        label="새 Password"
        hint="10자 이상"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
      />
      <TextField
        label="새 Password 확인"
        name="passwordConfirm"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
      />
      <FormError reserve>{state.error}</FormError>
      <Button type="submit" variant="solid" className="w-full" disabled={pending}>
        {pending ? "변경 중…" : "RESET"}
      </Button>
    </form>
  );
}
