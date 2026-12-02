"use client";

import { useActionState, useEffect, useRef } from "react";
import { animate, stagger } from "animejs";
import { Button } from "@/app/components/button";
import { FormError, TextField } from "@/app/components/field";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const ref = useRef<HTMLFormElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);

  // 로그인 뒤 돌아갈 주소 (proxy.ts 가 붙인 ?next=). 서버가 이 사이트 안의 경로인지 다시 검사한다.
  // Suspense 대체 화면의 폼이 그대로 쓰일 수도 있어 서버 prop 대신 주소창에서 읽는다.
  useEffect(() => {
    if (nextRef.current) nextRef.current.value = new URLSearchParams(location.search).get("next") ?? "";
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    // 입력칸 → 오류줄 → 버튼 순서로 차례로 떠오른다.
    const anim = animate(ref.current.children, {
      opacity: [0, 1],
      translateY: [10, 0],
      delay: stagger(70),
      duration: 700,
      ease: "outQuart",
    });
    return () => {
      anim.revert();
    };
  }, []);

  return (
    <form ref={ref} action={action} className="flex flex-col gap-7" noValidate>
      <input ref={nextRef} type="hidden" name="next" defaultValue="" />
      <TextField
        label="ID"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state.username}
        required
      />
      <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
      <FormError reserve>{state.error}</FormError>
      <Button type="submit" variant="solid" className="w-full" disabled={pending}>
        {pending ? "확인 중…" : "LOGIN"}
      </Button>
    </form>
  );
}
