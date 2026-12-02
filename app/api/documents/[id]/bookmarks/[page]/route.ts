import { addBookmark, removeBookmark, validatePage } from "@/lib/documents";
import { HttpError, json, parseId, route } from "@/lib/http";

type Ctx = RouteContext<"/api/documents/[id]/bookmarks/[page]">;

async function idsFrom(ctx: Ctx) {
  const params = await ctx.params;
  const id = parseId(params.id);
  if (!id) throw new HttpError(404, "문서를 찾을 수 없습니다.");
  return { id, page: validatePage(params.page) };
}

// 쪽에 책갈피 꽂기
export const PUT = route<Ctx>(async (_req, user, ctx) => {
  const { id, page } = await idsFrom(ctx);
  return json(await addBookmark(user.id, id, page));
});

// 책갈피 빼기
export const DELETE = route<Ctx>(async (_req, _user, ctx) => {
  const { id, page } = await idsFrom(ctx);
  return json(await removeBookmark(id, page));
});
