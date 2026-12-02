"use client";

import { useActionState } from "react";
import { Button } from "@/app/components/button";
import { FormError, TextField } from "@/app/components/field";
import { visit, type VisitState } from "../actions";

export function VisitForm() {
  const [state, action, pending] = useActionState<VisitState, FormData>(visit, {});
  return (
    <form action={action} className="flex flex-col gap-7">
      <p className="text-center text-xs leading-relaxed text-muted">방문자 코드를 입력하면 글을 읽어 볼 수 있습니다.</p>
      <TextField label="방문자 코드" name="code" autoComplete="off" spellCheck={false} required />
      <FormError reserve>{state.error}</FormError>
      <Button type="submit" variant="solid" className="w-full" disabled={pending}>
        {pending ? "확인 중…" : "ENTER"}
      </Button>
    </form>
  );
}
