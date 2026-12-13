import { HttpError, json, parseId, readJson, route } from "@/lib/http";
import { deleteScript, getScriptInfo, resetScript, saveScript } from "@/lib/scripts";
import { canReadPost } from "@/lib/secret";

type Ctx = RouteContext<"/api/logs/[id]/script">;

// 로그 스크립트 관리. 모두 로그를 만든 사람만 된다 (lib/scripts.ts 가 확인한다).

async function logIdFrom(ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (!id || !(await canReadPost("log", id))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  return id;
}

export const GET = route<Ctx>(async (_req, user, ctx) => {
  const logId = await logIdFrom(ctx);
  return json({ script: await getScriptInfo(user.id, logId) });
});

// 올리기·바꾸기. body: { source: JSON 파일 내용 }
export const PUT = route<Ctx>(async (req, user, ctx) => {
  const logId = await logIdFrom(ctx);
  const { source } = await readJson(req);
  if (typeof source !== "string") throw new HttpError(400, "잘못된 요청입니다.");
  await saveScript(user.id, logId, source);
  return json({ script: await getScriptInfo(user.id, logId) });
});

// 진행 초기화. body: { action: "reset" }
export const POST = route<Ctx>(async (req, user, ctx) => {
  const logId = await logIdFrom(ctx);
  const { action } = await readJson(req);
  if (action !== "reset") throw new HttpError(400, "잘못된 요청입니다.");
  await resetScript(user.id, logId);
  return json({ script: await getScriptInfo(user.id, logId) });
});

export const DELETE = route<Ctx>(async (_req, user, ctx) => {
  const logId = await logIdFrom(ctx);
  await deleteScript(user.id, logId);
  return json({ script: null });
});
