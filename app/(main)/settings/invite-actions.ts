"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { CUSTOM_CODE_RE, regenerateSignupCode, saveSignupCode, signupCodeFromEnv } from "@/lib/site-secrets";

/** 초대 코드를 새로 만든다. 예전 코드로는 더 이상 가입·비밀번호 재설정을 할 수 없다. */
export async function renewInviteCode(): Promise<{ error?: string }> {
  await requireUser();
  if (signupCodeFromEnv()) return { error: "SIGNUP_CODE 환경변수로 정한 코드라 여기서 바꿀 수 없습니다." };
  await regenerateSignupCode();
  refresh();
  return {};
}

/** 초대 코드를 직접 정한다. 기억하기 쉬운 값으로 바꿀 때 쓴다. */
export async function setInviteCode(raw: string): Promise<{ error?: string }> {
  await requireUser();
  if (signupCodeFromEnv()) return { error: "SIGNUP_CODE 환경변수로 정한 코드라 여기서 바꿀 수 없습니다." };
  const code = String(raw ?? "").trim();
  if (!CUSTOM_CODE_RE.test(code)) return { error: "영문·숫자·- 로 8~40자로 정해 주세요." };
  await saveSignupCode(code);
  refresh();
  return {};
}
