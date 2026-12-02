import { deleteComment } from "@/lib/documents";
import { HttpError, json, parseId, route } from "@/lib/http";

// 댓글 지우기 (적은 사람만)
export const DELETE = route<RouteContext<"/api/documents/[id]/memos/[memoId]/comments/[commentId]">>(
  async (_req, user, ctx) => {
    const params = await ctx.params;
    const id = parseId(params.id);
    const memoId = parseId(params.memoId);
    const commentId = parseId(params.commentId);
    if (!id || !memoId || !commentId) throw new HttpError(404, "댓글을 찾을 수 없습니다.");
    return json(await deleteComment(user.id, id, memoId, commentId));
  },
);
