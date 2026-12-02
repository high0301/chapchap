import { getSessionToken, userFromToken } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError, parseId, viewerRoute } from "@/lib/http";
import { assertItemAccess } from "@/lib/spaces";
import { getVisitorToken, visitorFromToken } from "@/lib/visitor";
import { canReadPost } from "@/lib/secret";
import { subscribe, type RealtimeEvent } from "@/lib/realtime";

// Server-Sent Events. 글 본문은 보내지 않고 "rev N 까지 바뀌었다" 는 신호만 보낸다.
// 클라이언트는 신호를 받으면 /posts?since=<내가 가진 rev> 로 변경분을 가져온다.
// 그래서 신호가 중복되거나 늦게 와도, 끊겼다 붙어도 결과가 항상 같다.

const HEARTBEAT_MS = 25_000;

export const GET = viewerRoute<RouteContext<"/api/logs/[id]/stream">>("log", async (req, viewer, ctx) => {
  const logId = parseId((await ctx.params).id);
  if (!logId) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  await assertItemAccess(viewer, "log", logId);
  const [log] = await sql`select id from logs where id = ${logId}`;
  if (!log) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  if (!(await canReadPost("log", logId))) throw new HttpError(404, "로그를 찾을 수 없습니다.");
  // 회원은 세션, 방문자는 방문자 접속이 살아 있는지 주기적으로 다시 본다.
  const token = viewer.kind === "member" ? (await getSessionToken())! : (await getVisitorToken())!;
  const alive = viewer.kind === "member" ? () => userFromToken(token) : () => visitorFromToken(token);

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const send = (e: RealtimeEvent) => write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);

      const unsubscribe = await subscribe(logId, send);

      const heartbeat = setInterval(async () => {
        // 로그아웃·방문자 코드 변경 등으로 접속이 끊겼으면 스트림도 닫는다.
        if (!(await alive().catch(() => null))) return cleanup();
        write(`: ping\n\n`);
      }, HEARTBEAT_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", cleanup);

      write(`retry: 2000\n\n`);
      write(`event: ready\ndata: {}\n\n`);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform: Next.js 의 gzip 압축이 스트림을 버퍼링하지 않게 한다.
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
