import { after } from "next/server";
import { addComment } from "@/lib/documents";
import { HttpError, json, parseId, readJson, route } from "@/lib/http";

// 메모에 댓글 달기 { body }. 메모를 단 사람과 먼저 댓글을 단 사람에게 푸시로 알린다.
export const POST = route<RouteContext<"/api/documents/[id]/memos/[memoId]/comments">>(async (req, user, ctx) => {
  const params = await ctx.params;
  const id = parseId(params.id);
  const memoId = parseId(params.memoId);
  if (!id || !memoId) throw new HttpError(404, "메모를 찾을 수 없습니다.");
  const { annotations, notify } = await addComment(user.id, id, memoId, await readJson(req));
  // 푸시는 응답을 늦추지 않도록 응답 후에 보낸다.
  after(notify);
  return json(annotations, { status: 201 });
});
