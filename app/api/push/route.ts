import { sql } from "@/lib/db";
import { HttpError, json, readJson, route } from "@/lib/http";
import { isAllowedPushEndpoint, vapidPublicKey } from "@/lib/push";

// GET: 공개키 조회 / POST: 구독 등록 / PUT: 구독 해제 (JSON 본문이 필요해서 DELETE 대신 PUT)

export const GET = route(async () => {
  return json({ publicKey: await vapidPublicKey() });
});

export const POST = route(async (req, user) => {
  const data = await readJson(req);
  const endpoint = data.endpoint;
  const keys = data.keys as { p256dh?: unknown; auth?: unknown } | undefined;
  if (
    typeof endpoint !== "string" ||
    endpoint.length > 1000 ||
    !isAllowedPushEndpoint(endpoint) ||
    typeof keys?.p256dh !== "string" ||
    typeof keys?.auth !== "string" ||
    keys.p256dh.length > 200 ||
    keys.auth.length > 100
  ) {
    throw new HttpError(400, "지원하지 않는 푸시 구독입니다.");
  }
  await sql`
    insert into push_subscriptions (user_id, endpoint, p256dh, auth)
    values (${user.id}, ${endpoint}, ${keys.p256dh}, ${keys.auth})
    on conflict (endpoint) do update
      set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`;
  return json({ ok: true });
});

export const PUT = route(async (req, user) => {
  const { endpoint } = await readJson(req);
  if (typeof endpoint !== "string") throw new HttpError(400, "잘못된 요청입니다.");
  await sql`delete from push_subscriptions where endpoint = ${endpoint} and user_id = ${user.id}`;
  return json({ ok: true });
});
