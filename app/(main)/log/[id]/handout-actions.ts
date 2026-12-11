"use server";

import { requireUser } from "@/lib/auth";
import { createHandout, listHandouts, readHandoutForm, updateHandout } from "@/lib/handouts";
import { HttpError } from "@/lib/http";
import { canReadPost } from "@/lib/secret";
import type { Handout } from "@/lib/types";

type Result = { error?: string; handouts?: Handout[] };

/**
 * 핸드아웃 올리기·고치기. 그림(multipart)을 받아야 해서 JSON 만 받는 API(lib/http.ts route) 대신
 * 다른 그림 업로드처럼 서버 액션으로 둔다. 지우기와 목록은 API(/api/logs/[id]/handouts) 그대로.
 * form: title, body, image(선택) 또는 removeImage=1, publish=1(공개), 고칠 때는 handoutId
 */
export async function saveHandout(logId: number, form: FormData): Promise<Result> {
  const user = await requireUser();
  try {
    if (!Number.isInteger(logId) || logId <= 0 || !(await canReadPost("log", logId))) {
      throw new HttpError(404, "로그를 찾을 수 없습니다.");
    }
    const input = await readHandoutForm(form);
    const raw = form.get("handoutId");
    const handoutId = typeof raw === "string" && /^\d{1,9}$/.test(raw) ? Number(raw) : null;
    if (raw !== null && handoutId === null) throw new HttpError(400, "잘못된 요청입니다.");
    if (handoutId) await updateHandout(user.id, logId, handoutId, input);
    else await createHandout(user.id, logId, input);
    return { handouts: await listHandouts(logId, user.id) };
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message };
    console.error(e);
    return { error: "저장하지 못했습니다." };
  }
}
