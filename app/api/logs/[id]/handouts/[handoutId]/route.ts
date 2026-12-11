import { HttpError, json, parseId, readJson, route } from "@/lib/http";
import { deleteHandout, listHandouts, setHandoutPublished } from "@/lib/handouts";
import { canReadPost } from "@/lib/secret";

type Ctx = RouteContext<"/api/logs/[id]/handouts/[handoutId]">;

async function idsFrom(ctx: Ctx) {
  const p = await ctx.params;
  const logId = parseId(p.id);
  const handoutId = parseId(p.handoutId);
  if (!logId || !(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  if (!handoutId) throw new HttpError(404, "핸드아웃을 찾을 수 없습니다.");
  return { logId, handoutId };
}

// 고치기는 서버 액션(app/(main)/log/[id]/handout-actions.ts)이 맡는다.
export const DELETE = route<Ctx>(async (_req, user, ctx) => {
  const { logId, handoutId } = await idsFrom(ctx);
  await deleteHandout(user.id, logId, handoutId);
  return json({ handouts: await listHandouts(logId, user.id) });
});

// 공개하기 / 다시 숨기기. body: { published: boolean }
export const PATCH = route<Ctx>(async (req, user, ctx) => {
  const { logId, handoutId } = await idsFrom(ctx);
  const { published } = await readJson(req);
  if (typeof published !== "boolean") throw new HttpError(400, "잘못된 요청입니다.");
  await setHandoutPublished(user.id, logId, handoutId, published);
  return json({ handouts: await listHandouts(logId, user.id) });
});
