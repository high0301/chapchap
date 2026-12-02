import { toggleMemoReaction } from "@/lib/documents";
import { HttpError, json, parseId, readJson, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";

// 메모·메모 댓글의 이모지 반응 켜고 끄기 { kind: "memo" | "memoComment", id, key }
// 방문자도 반응을 단다 (actorId 가 음수)
export const POST = viewerRoute<RouteContext<"/api/documents/[id]/reactions">>("documents", async (req, viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "문서를 찾을 수 없습니다.");
  await assertItemAccess(viewer, "documents", id);
  return json(await toggleMemoReaction(viewer.actorId, id, await readJson(req)));
});
