import { after } from "next/server";
import { getLog, listChangesSince, listPosts } from "@/lib/data";
import { parseDiceRequest, rollDice } from "@/lib/dice";
import { HttpError, json, optionalId, parseId, readJson, route, viewerRoute } from "@/lib/http";
import { readLinks } from "@/lib/board-links";
import { assertItemAccess } from "@/lib/spaces";
import { LOG_LINKS_MAX } from "@/lib/types";
import { createPost, validateBody } from "@/lib/posts";
import { notifyNewPost } from "@/lib/push";
import { canReadPost } from "@/lib/secret";

type Ctx = RouteContext<"/api/logs/[id]/posts">;

async function logIdFrom(ctx: Ctx) {
  const id = parseId((await ctx.params).id);
  if (!id) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  return id;
}

// ?since=<rev>  : 그 이후 변경분 (재동기화)
// ?before=<id>  : 이전 글 페이지
// ?page=<id>    : 그 채팅 페이지의 글만 (0 = 기본 페이지 메인). before 와 함께 쓴다.
export const GET = viewerRoute<Ctx>("log", async (req, viewer, ctx) => {
  const logId = await logIdFrom(ctx);
  await assertItemAccess(viewer, "log", logId);
  // 읽을 수 없는 비밀 로그
  if (!(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  const params = new URL(req.url).searchParams;

  const since = params.get("since");
  if (since !== null) {
    if (!/^\d{1,15}$/.test(since)) throw new HttpError(400, "잘못된 요청입니다.");
    const posts = await listChangesSince(logId, Number(since));
    return json({ posts });
  }

  const before = parseId(params.get("before"));
  const page = params.get("page");
  const pageId = page === null ? undefined : page === "0" ? null : parseId(page);
  if (pageId === 0 || (page !== null && page !== "0" && pageId === null)) throw new HttpError(400, "잘못된 요청입니다.");
  return json(await listPosts(logId, before ?? undefined, pageId));
});

export const POST = route<Ctx>(async (req, user, ctx) => {
  const logId = await logIdFrom(ctx);
  const data = await readJson(req);

  const kind = data.kind;
  if (kind !== "character" && kind !== "narration") throw new HttpError(400, "잘못된 요청입니다.");
  let characterId: number | null = null;
  let standingImageId: number | null = null;
  let avatarImageId: number | null = null;
  if (kind === "character") {
    if (typeof data.characterId !== "number" || !Number.isInteger(data.characterId)) {
      throw new HttpError(400, "캐릭터를 선택하세요.");
    }
    characterId = data.characterId;
    // 표정 이미지는 고르지 않으면 null. 이 캐릭터의 이미지인지는 createPost 에서 확인한다.
    standingImageId = optionalId(data.standingImageId);
    avatarImageId = optionalId(data.avatarImageId);
  }
  // 주사위는 종류·개수만 받고 서버에서 굴린다. 주사위가 있으면 본문은 비어도 된다.
  const pageId = optionalId(data.pageId);
  const diceRequest = parseDiceRequest(data.dice);
  // 링크만 거는 글도 된다 (본문 없이)
  const l = readLinks(data.links ?? [], LOG_LINKS_MAX);
  if ("error" in l) throw new HttpError(400, l.error);
  const body = validateBody(data.body, { allowEmpty: diceRequest.length > 0 || l.links.length > 0 });
  const dice = rollDice(diceRequest);

  const post = await createPost(user.id, logId, {
    kind,
    characterId,
    body,
    dice,
    standingImageId,
    avatarImageId,
    pageId,
    links: l.links,
  });

  // 푸시는 응답을 늦추지 않도록 응답 후에 보낸다.
  after(async () => {
    const log = await getLog(logId);
    await notifyNewPost(post, log?.title ?? null);
  });

  return json({ post }, { status: 201 });
});
