import { HttpError, json, parseId, viewerRoute } from "@/lib/http";
import { listHandouts } from "@/lib/handouts";
import { canReadPost } from "@/lib/secret";
import { assertItemAccess } from "@/lib/spaces";

type Ctx = RouteContext<"/api/logs/[id]/handouts">;

// 올리기·고치기는 그림을 받아야 해서 서버 액션(app/(main)/log/[id]/handout-actions.ts)이 맡는다.
export const GET = viewerRoute<Ctx>("log", async (_req, viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id || !(await canReadPost("log", id))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  await assertItemAccess(viewer, "log", id);
  return json({ handouts: await listHandouts(id, viewer.kind === "member" ? viewer.user.id : null) });
});
