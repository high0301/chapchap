import { HttpError, json, optionalId, parseId, readJson, route } from "@/lib/http";
import { markSharedRead } from "@/lib/log-pages";
import { canReadPost } from "@/lib/secret";

// 통합·개인 방식 로그에서 통합 대화를 어디까지 봤는지 남긴다. body: { postId }
export const PUT = route<RouteContext<"/api/logs/[id]/shared-read">>(async (req, user, ctx) => {
  const logId = parseId((await ctx.params).id);
  if (!logId || !(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  const postId = optionalId((await readJson(req)).postId);
  if (!postId) throw new HttpError(400, "잘못된 요청입니다.");
  await markSharedRead(logId, user.id, postId);
  return json({ ok: true });
});
