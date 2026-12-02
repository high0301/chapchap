import { deleteNote } from "@/lib/bookmarks";
import { HttpError, json, parseId, route } from "@/lib/http";

type Ctx = RouteContext<"/api/logs/[id]/posts/[postId]/bookmark/notes/[noteId]">;

export const DELETE = route<Ctx>(async (_req, user, ctx) => {
  const params = await ctx.params;
  const logId = parseId(params.id);
  const postId = parseId(params.postId);
  const noteId = parseId(params.noteId);
  if (!logId || !postId || !noteId) throw new HttpError(404, "메모를 찾을 수 없습니다.");
  const post = await deleteNote(user.id, logId, postId, noteId);
  return json({ post });
});
