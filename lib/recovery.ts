import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export function sameSecret(a: string, b: string) {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

// 헷갈리는 글자(0/O, 1/I)를 뺀 32자. 32 는 256 의 약수라 바이트 % 32 가 고르게 나온다.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 복구·재설정 코드. XXXX-XXXX-XXXX (60비트) */
export function newCode() {
  const chars = [...randomBytes(12)].map((b) => ALPHABET[b % 32]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join("")).join("-");
}

/** 입력한 코드의 대소문자·하이픈·공백을 무시하고 해시한다. */
export function hashCode(code: string) {
  return createHash("sha256").update(code.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
}

// ---- super 계정 ----
// Railway 변수 SUPER_USERNAME / SUPER_PASSWORD 로만 정한다 (DB 에 없다). 둘 다 없으면 꺼져 있다.
// 로그인하면 계정 복구 화면(/recovery)만 열린다. 요청마다 읽으므로 배포 뒤에 변수를 넣어도 된다.

export const SUPER_COOKIE = "rp_super";
const SUPER_MINUTES = 60;
export const SUPER_PASSWORD_MIN = 20;

function superConfig() {
  const username = process.env.SUPER_USERNAME?.trim().toLowerCase();
  const password = process.env.SUPER_PASSWORD;
  if (!username || !password || password.length < SUPER_PASSWORD_MIN) return null;
  return { username, password };
}

/** 로그인 폼에 넣은 아이디·비밀번호가 super 계정인지 */
export function isSuperLogin(username: string, password: string) {
  const c = superConfig();
  return !!c && username === c.username && sameSecret(password, c.password);
}

// 쿠키 = 만료시각.서명. 서명 키가 변수에서 나오므로 변수를 바꾸거나 지우면 열려 있던 super 접속도 끊긴다.
function sign(expires: number) {
  const c = superConfig();
  if (!c) return null;
  return createHmac("sha256", `${c.username}\n${c.password}`).update(`super:${expires}`).digest("base64url");
}

export async function createSuperSession() {
  const expires = Date.now() + SUPER_MINUTES * 60 * 1000;
  (await cookies()).set(SUPER_COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
}

export async function isSuper() {
  const value = (await cookies()).get(SUPER_COOKIE)?.value;
  const [exp, sig] = value?.split(".") ?? [];
  const expires = Number(exp);
  if (!sig || !(expires > Date.now())) return false;
  const expected = sign(expires);
  return !!expected && sameSecret(sig, expected);
}

export async function destroySuperSession() {
  (await cookies()).delete(SUPER_COOKIE);
}
