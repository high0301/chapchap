import { addBookmark, removeBookmark, validateNote } from "@/lib/bookmarks";
import { HttpError, json, parseId, readJson, route } from "@/lib/http";

type Ctx = RouteContext<"/api/logs/[id]/posts/[postId]/bookmark">;

async function idsFrom(ctx: Ctx) {
  const params = await ctx.params;
  const logId = parseId(params.id);
  const postId = parseId(params.postId);
  if (!logId || !postId) throw new HttpError(404, "글을 찾을 수 없습니다.");
  return { logId, postId };
}

// 책갈피 꽂기 (메모는 선택)
export const PUT = route<Ctx>(async (req, user, ctx) => {
  const { logId, postId } = await idsFrom(ctx);
  const note = validateNote((await readJson(req)).note, { optional: true });
  const post = await addBookmark(user.id, logId, postId, note);
  return json({ post });
});

// 책갈피 빼기 (메모도 함께 지워짐)
export const DELETE = route<Ctx>(async (_req, _user, ctx) => {
  const { logId, postId } = await idsFrom(ctx);
  const post = await removeBookmark(logId, postId);
  return json({ post });
});
