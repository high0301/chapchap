import { renderGallery } from "@/lib/gallery-image";
import { getHandoutImage } from "@/lib/handouts";
import { HttpError, parseId, viewerRoute } from "@/lib/http";
import { canReadPost } from "@/lib/secret";
import { assertItemAccess } from "@/lib/spaces";

const THUMB_WIDTH = 480;

// 핸드아웃 그림. ?thumb=1 이면 목록용 작은 그림. 주소에 ?v=<고친 시각> 이 붙으므로 같은 주소는 바뀌지 않는다 → 오래 캐시한다.
export const GET = viewerRoute<RouteContext<"/api/logs/[id]/handouts/[handoutId]/image">>("log", async (req, viewer, ctx) => {
  const p = await ctx.params;
  const logId = parseId(p.id);
  const id = parseId(p.handoutId);
  if (!logId || !id || !(await canReadPost("log", logId))) throw new HttpError(404, "Not found");
  await assertItemAccess(viewer, "log", logId);
  const stored = await getHandoutImage(logId, id, viewer.kind === "member" ? viewer.user.id : null);
  if (!stored) throw new HttpError(404, "Not found");
  const image = new URL(req.url).searchParams.get("thumb") === "1" ? await renderGallery(stored, THUMB_WIDTH) : stored;
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(image.length),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
