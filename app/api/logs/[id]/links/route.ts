import { listLogLinks } from "@/lib/data";
import { HttpError, json, parseId, viewerRoute } from "@/lib/http";
import { canReadPost } from "@/lib/secret";
import { assertItemAccess } from "@/lib/spaces";

// 로그의 링크 모아보기: 링크를 건 글과 그 링크들 (모든 채팅 페이지)
export const GET = viewerRoute<RouteContext<"/api/logs/[id]/links">>("log", async (_req, viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id || !(await canReadPost("log", id))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  await assertItemAccess(viewer, "log", id);
  return json({ entries: await listLogLinks(id) });
});
