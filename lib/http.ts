import "server-only";
import { connection } from "next/server";
import { canView, getCurrentUser, getViewer, type User, type Viewer } from "./auth";
import type { VisitorSection } from "./visitor-shared";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...init?.headers },
  });
}

/** Route Handler 공통 래퍼: 인증, 상태변경 요청의 Origin 검사, 에러 응답 처리. */
export function route<C>(handler: (req: Request, user: User, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    // 로그인한 사용자만 쓰는 API 라서 빌드 때 미리 렌더링하지 않고 항상 요청 시점에 실행한다.
    await connection();
    try {
      if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
      const user = await getCurrentUser();
      if (!user) throw new HttpError(401, "로그인이 필요합니다.");
      return await handler(req, user, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
      console.error(e);
      return json({ error: "서버 오류가 발생했습니다." }, { status: 500 });
    }
  };
}

/**
 * 방문자도 쓰는 API(읽기, 이모지 반응)용 래퍼. section 메뉴를 열어 둔 방문자와 회원만 통과한다.
 * 이 래퍼를 쓰는 처리기는 viewer.readOnly 일 때 글을 쓰거나 고치지 않아야 한다.
 */
export function viewerRoute<C>(
  section: VisitorSection | "home" | ((ctx: C) => VisitorSection | "home" | Promise<VisitorSection | "home">),
  handler: (req: Request, viewer: Viewer, ctx: C) => Promise<Response>,
) {
  return async (req: Request, ctx: C) => {
    await connection();
    try {
      if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
      const viewer = await getViewer();
      if (!viewer) throw new HttpError(401, "로그인이 필요합니다.");
      const s = typeof section === "function" ? await section(ctx) : section;
      if (!canView(viewer, s)) throw new HttpError(403, "볼 수 없는 페이지입니다.");
      return await handler(req, viewer, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
      console.error(e);
      return json({ error: "서버 오류가 발생했습니다." }, { status: 500 });
    }
  };
}

/** 방문자 중 하나라도 이 메뉴 중 하나를 볼 수 있으면 통과 (캐릭터 이미지처럼 여러 메뉴에서 쓰는 것) */
export function anySection(...sections: VisitorSection[]) {
  return async () => {
    const viewer = await getViewer();
    if (viewer?.kind !== "visitor") return "home" as const;
    return sections.find((s) => viewer.sections.includes(s)) ?? sections[0];
  };
}

function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) throw new HttpError(403, "잘못된 요청입니다.");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "잘못된 요청입니다.");
  }
  if (originHost !== host) throw new HttpError(403, "잘못된 요청입니다.");
  if (req.method !== "DELETE" && !req.headers.get("content-type")?.startsWith("application/json")) {
    throw new HttpError(415, "JSON 요청만 허용됩니다.");
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new HttpError(400, "요청 형식이 올바르지 않습니다.");
}

/** JSON 으로 받은 id. 없으면(null/undefined) null, 양의 정수가 아니면 400. */
export function optionalId(v: unknown) {
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v <= 0) throw new HttpError(400, "잘못된 요청입니다.");
  return v;
}

export function parseId(value: string | null | undefined) {
  if (!value || !/^\d{1,9}$/.test(value)) return null;
  return Number(value);
}
