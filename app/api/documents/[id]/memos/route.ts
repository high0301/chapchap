import { addMemo } from "@/lib/documents";
import { HttpError, json, parseId, readJson, route } from "@/lib/http";

// 쪽 위의 한 점에 메모 달기 { page, x, y, body }
export const POST = route<RouteContext<"/api/documents/[id]/memos">>(async (req, user, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "문서를 찾을 수 없습니다.");
  return json(await addMemo(user.id, id, await readJson(req)), { status: 201 });
});
