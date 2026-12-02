import { addNote, validateNote } from "@/lib/bookmarks";
import { HttpError, json, parseId, readJson, route } from "@/lib/http";

type Ctx = RouteContext<"/api/logs/[id]/posts/[postId]/bookmark/notes">;

export const POST = route<Ctx>(async (req, user, ctx) => {
  const params = await ctx.params;
  const logId = parseId(params.id);
  const postId = parseId(params.postId);
  if (!logId || !postId) throw new HttpError(404, "글을 찾을 수 없습니다.");
  const body = validateNote((await readJson(req)).body)!;
  const post = await addNote(user.id, logId, postId, body);
  return json({ post }, { status: 201 });
});
