import { HttpError, json, parseId, readJson, route } from "@/lib/http";
import { deleteLogPage, listLogPages, renameLogPage, validatePageName } from "@/lib/log-pages";
import { canReadPost } from "@/lib/secret";

type Ctx = RouteContext<"/api/logs/[id]/pages/[pageId]">;

async function idsFrom(ctx: Ctx) {
  const p = await ctx.params;
  const logId = parseId(p.id);
  const pageId = parseId(p.pageId);
  if (!logId || !(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  if (!pageId) throw new HttpError(404, "페이지를 찾을 수 없습니다.");
  return { logId, pageId };
}

export const PATCH = route<Ctx>(async (req, _user, ctx) => {
  const { logId, pageId } = await idsFrom(ctx);
  const data = await readJson(req);
  await renameLogPage(logId, pageId, validatePageName(data.name));
  return json({ pages: await listLogPages(logId) });
});

export const DELETE = route<Ctx>(async (_req, _user, ctx) => {
  const { logId, pageId } = await idsFrom(ctx);
  await deleteLogPage(logId, pageId);
  return json({ pages: await listLogPages(logId) });
});
