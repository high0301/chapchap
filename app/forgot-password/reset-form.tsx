"use client";

import { useActionState } from "react";
import { Button } from "@/app/components/button";
import { FormError, TextField } from "@/app/components/field";
import { resetPassword, type ResetState } from "../actions";

export function ResetForm() {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetPassword, {});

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
      <TextField label="초대 코드" hint="Settings 에 있는 현재 초대 코드" name="code" autoComplete="off" spellCheck={false} required />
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
