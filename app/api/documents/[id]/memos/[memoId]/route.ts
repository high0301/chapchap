import { deleteMemo, updateMemo } from "@/lib/documents";
import { HttpError, json, parseId, readJson, route } from "@/lib/http";

type Ctx = RouteContext<"/api/documents/[id]/memos/[memoId]">;

async function idsFrom(ctx: Ctx) {
  const params = await ctx.params;
  const id = parseId(params.id);
  const memoId = parseId(params.memoId);
  if (!id || !memoId) throw new HttpError(404, "메모를 찾을 수 없습니다.");
  return { id, memoId };
}

// 내용 고치기·자리 옮기기 { body?, page?, x?, y? } (적은 사람만)
export const PATCH = route<Ctx>(async (req, user, ctx) => {
  const { id, memoId } = await idsFrom(ctx);
  return json(await updateMemo(user.id, id, memoId, await readJson(req)));
});

export const DELETE = route<Ctx>(async (_req, user, ctx) => {
  const { id, memoId } = await idsFrom(ctx);
  return json(await deleteMemo(user.id, id, memoId));
});
