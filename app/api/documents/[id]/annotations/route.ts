import { listAnnotations } from "@/lib/documents";
import { canReadPost } from "@/lib/secret";
import { HttpError, json, parseId, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";

// 문서의 책갈피·메모 전부
export const GET = viewerRoute<RouteContext<"/api/documents/[id]/annotations">>("documents", async (_req, viewer, ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "문서를 찾을 수 없습니다.");
  await assertItemAccess(viewer, "documents", id);
  if (!(await canReadPost("document", id))) throw new HttpError(404, "문서를 찾을 수 없습니다.");
  return json(await listAnnotations(id));
});
