"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { saveVisitorSettings } from "@/lib/visitor";
import { VISITOR_CODE_MAX, VISITOR_CODE_MIN } from "@/lib/visitor-shared";

/** 방문자 코드·열람 게시판·가린 갤러리 공개 여부를 저장한다. 코드를 바꾸거나 끄면 기존 방문자 접속은 끊긴다. 회원 누구나. */
export async function saveVisitor(input: { code: string; spaceIds: unknown; showBlurred: unknown }): Promise<{ error?: string }> {
  await requireUser();
  const code = typeof input.code === "string" ? input.code.normalize("NFC").trim() : "";
  if (code && (code.length < VISITOR_CODE_MIN || code.length > VISITOR_CODE_MAX)) {
    return { error: `방문자 코드는 ${VISITOR_CODE_MIN}~${VISITOR_CODE_MAX}자로 정하세요.` };
  }
  if (code && process.env.SIGNUP_CODE && code === process.env.SIGNUP_CODE.trim()) {
    return { error: "회원가입 코드와 다른 코드를 쓰세요." };
  }
  // 없는 게시판 id 는 저장할 때 걸러진다 (lib/visitor.ts)
  const spaceIds = Array.isArray(input.spaceIds)
    ? [...new Set(input.spaceIds.filter((v): v is number => Number.isInteger(v) && v > 0 && v < 2 ** 31))]
    : [];
  await saveVisitorSettings({ code: code || null, spaceIds, showBlurred: input.showBlurred === true });
  refresh();
  return {};
}
