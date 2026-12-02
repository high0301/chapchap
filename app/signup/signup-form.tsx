"use client";

import { useActionState } from "react";
import { Button } from "@/app/components/button";
import { FormError, TextField } from "@/app/components/field";
import { signup, type SignupState } from "../actions";

export function SignupForm({ needCode }: { needCode: boolean }) {
  const [state, action, pending] = useActionState<SignupState, FormData>(signup, {});

  return (
    <form action={action} className="flex flex-col gap-7">
      {!needCode && (
        <p className="text-sm leading-relaxed text-muted">
          첫 번째 가입자가 이 사이트의 주인이 됩니다. 가입한 뒤 Settings 에서 초대 코드를 확인해 함께 쓸 사람에게 알려 주세요.
        </p>
      )}
      <TextField
        label="ID"
        hint="영문 소문자, 숫자, _ · 3~32자"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        pattern="[a-z0-9_]{3,32}"
        title="영문 소문자, 숫자, _ 로 3~32자"
        defaultValue={state.username}
        required
      />
      <TextField label="Name" name="displayName" maxLength={40} defaultValue={state.displayName} required />
      <TextField
        label="Password"
        hint="10자 이상"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
      />
      <TextField
        label="Password 확인"
        name="passwordConfirm"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
      />
      {needCode && (
        <TextField
          label="초대 코드"
          hint="사이트 주인에게 받은 코드"
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
        />
      )}
      <FormError reserve>{state.error}</FormError>
      <Button type="submit" variant="solid" className="w-full" disabled={pending}>
        {pending ? "가입 중…" : "SIGN UP"}
      </Button>
    </form>
  );
}
