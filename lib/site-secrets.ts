import "server-only";
import { randomInt } from "node:crypto";
import webpush from "web-push";
import { sql } from "./db";

/*
  배포용: 환경변수를 몰라도 바로 쓸 수 있도록, 비어 있는 값은 앱이 처음 쓸 때 만들어 DB(app_secrets)에 둔다.
  환경변수를 넣으면 그 값이 우선한다.
*/

/** key 가 없으면 make() 로 만들어 넣고, 있으면 있는 값을 돌려준다 (동시에 불려도 하나만 남는다). */
async function getOrCreate(key: string, make: () => string) {
  const [row] = await sql<{ value: string }[]>`
    insert into app_secrets (key, value) values (${key}, ${make()})
    on conflict (key) do update set key = excluded.key
    returning value`;
  return row.value;
}

// 헷갈리는 글자(0/O, 1/I/L)를 뺀 대문자·숫자. 12자 ≈ 59비트 + 가입 시도 횟수 제한.
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function makeCode() {
  const chars = Array.from({ length: 12 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/** 가입·비밀번호 재설정 코드 (초대 코드). SIGNUP_CODE 환경변수가 있으면 그 값. */
export async function signupCode() {
  return process.env.SIGNUP_CODE || getOrCreate("signup_code", makeCode);
}

/** 환경변수로 정한 코드면 앱에서 바꿀 수 없다 */
export const signupCodeFromEnv = () => Boolean(process.env.SIGNUP_CODE);

/** 초대 코드를 새로 만든다. 이전 코드는 더 이상 쓸 수 없다. */
export async function regenerateSignupCode() {
  const code = makeCode();
  await saveSignupCode(code);
  return code;
}

/** 직접 정하는 초대 코드: 영문·숫자·- 로 8~40자. 비교할 때 대소문자는 가리지 않는다. */
export const CUSTOM_CODE_RE = /^[A-Za-z0-9-]{8,40}$/;

/** 초대 코드를 정한 값으로 바꾼다. 이전 코드는 더 이상 쓸 수 없다. */
export async function saveSignupCode(code: string) {
  await sql`
    insert into app_secrets (key, value) values ('signup_code', ${code})
    on conflict (key) do update set value = excluded.value, created_at = now()`;
}

/** 아직 아무도 가입하지 않았으면 첫 가입자는 코드 없이 가입한다 (사이트 주인). */
export async function hasAnyUser() {
  const [row] = await sql<{ exists: boolean }[]>`select exists (select 1 from users)`;
  return row.exists;
}

let vapid: Promise<{ publicKey: string; privateKey: string }> | undefined;

/** 푸시 알림 키. VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY 가 없으면 한 번 만들어 DB 에 둔다. */
export function vapidKeys() {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (pub && priv) return Promise.resolve({ publicKey: pub, privateKey: priv });
  vapid ??= getOrCreate("vapid", () => JSON.stringify(webpush.generateVAPIDKeys()))
    .then((v) => JSON.parse(v) as { publicKey: string; privateKey: string })
    .catch((e) => {
      vapid = undefined; // DB 가 잠깐 안 될 때 영영 실패로 남지 않게
      throw e;
    });
  return vapid;
}

/** VAPID subject. 애플 푸시는 localhost 주소를 거부하므로 Railway 공개 도메인을 기본으로 쓴다. */
export function vapidSubject() {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  return domain ? `https://${domain}` : "mailto:admin@example.com";
}
