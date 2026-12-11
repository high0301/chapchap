import { HttpError, json, parseId, readJson, route, viewerRoute } from "@/lib/http";
import { createLogPage, listLogPages, validatePageName } from "@/lib/log-pages";
import { canReadPost } from "@/lib/secret";
import { assertItemAccess } from "@/lib/spaces";

type Ctx = RouteContext<"/api/logs/[id]/pages">;

async function logIdFrom(ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  // 읽을 수 없는 비밀 로그도 없는 로그처럼 답한다.
  if (!id || !(await canReadPost("log", id))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  return id;
}

// 채팅 페이지(탭) 목록. 기본 페이지(메인)는 목록에 없다.
export const GET = viewerRoute<Ctx>("log", async (_req, viewer, ctx) => {
  const id = await logIdFrom(ctx);
  // 배포용: 닫힌 게시판의 로그는 방문자에게 없는 것처럼
  await assertItemAccess(viewer, "log", id);
  return json({ pages: await listLogPages(id) });
});

export const POST = route<Ctx>(async (req, _user, ctx) => {
  const logId = await logIdFrom(ctx);
  const data = await readJson(req);
  const page = await createLogPage(logId, validatePageName(data.name));
  return json({ page, pages: await listLogPages(logId) }, { status: 201 });
});
