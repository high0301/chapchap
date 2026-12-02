import { HttpError, json, optionalId, parseId, readJson, route } from "@/lib/http";
import { deletePost, editPost, validateBody } from "@/lib/posts";

type Ctx = RouteContext<"/api/logs/[id]/posts/[postId]">;

async function idsFrom(ctx: Ctx) {
  const params = await ctx.params;
  const logId = parseId(params.id);
  const postId = parseId(params.postId);
  if (!logId || !postId) throw new HttpError(404, "글을 찾을 수 없습니다.");
  return { logId, postId };
}

export const PATCH = route<Ctx>(async (req, user, ctx) => {
  const { logId, postId } = await idsFrom(ctx);
  // 비우는 것은 주사위가 있는 글에만 허용된다 (editPost 의 조건에서 걸러짐).
  const data = await readJson(req);
  const body = validateBody(data.body, { allowEmpty: true });
  // 표정은 보냈을 때만 바꾼다 (없으면 그대로).
  const look =
    "standingImageId" in data || "avatarImageId" in data
      ? { standingImageId: optionalId(data.standingImageId), avatarImageId: optionalId(data.avatarImageId) }
      : undefined;
  const post = await editPost(user.id, logId, postId, body, look);
  return json({ post });
});

export const DELETE = route<Ctx>(async (_req, user, ctx) => {
  const { logId, postId } = await idsFrom(ctx);
  await deletePost(user.id, logId, postId);
  return json({ ok: true });
});
