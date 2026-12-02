import { actingId } from "@/lib/auth";
import { toggleNoteReaction } from "@/lib/bookmarks";
import { HttpError, json, parseId, readJson, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";
import { canReadPost } from "@/lib/secret";

type Ctx = RouteContext<"/api/logs/[id]/posts/[postId]/bookmark/notes/[noteId]/reactions">;

// 책갈피 메모의 이모지 반응 켜고 끄기 { key }
// 방문자도 반응을 단다 (actorId 가 음수)
export const POST = viewerRoute<Ctx>("log", async (req, viewer, ctx) => {
  const params = await ctx.params;
  const logId = parseId(params.id);
  const postId = parseId(params.postId);
  const noteId = parseId(params.noteId);
  if (!logId || !postId || !noteId) throw new HttpError(404, "메모를 찾을 수 없습니다.");
  await assertItemAccess(viewer, "log", logId);
  if (!(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  const actor = await actingId(viewer);
  if (actor === null) throw new HttpError(429, "요청이 너무 많습니다. 잠시 뒤에 다시 시도하세요.");
  const post = await toggleNoteReaction(actor, logId, postId, noteId, (await readJson(req)).key);
  return json({ post });
});
