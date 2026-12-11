import { HttpError, json, parseId, route } from "@/lib/http";
import { markHandoutRead } from "@/lib/handouts";
import { canReadPost } from "@/lib/secret";

// 공개된 핸드아웃을 팝업으로 열어 봤다 → 알림 표시를 끈다.
export const PUT = route<RouteContext<"/api/logs/[id]/handouts/[handoutId]/read">>(async (_req, user, ctx) => {
  const p = await ctx.params;
  const logId = parseId(p.id);
  const handoutId = parseId(p.handoutId);
  if (!logId || !(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  if (!handoutId) throw new HttpError(404, "핸드아웃을 찾을 수 없습니다.");
  await markHandoutRead(user.id, logId, handoutId);
  return json({ ok: true });
});
