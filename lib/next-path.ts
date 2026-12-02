// 로그인 뒤 돌아갈 주소(?next=). 다른 사이트로 보내는 데 쓰이지 않도록 이 사이트 안의 경로만 받는다.
// (iOS 는 홈 화면 앱마다 쿠키가 따로라, 투두 아이콘으로 처음 열면 로그인부터 하고 투두로 돌아와야 한다.)

/** proxy 가 페이지에 넘겨 주는 현재 경로 헤더 */
export const PATH_HEADER = "x-rp-path";

export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/home";
  }
  return value === "/" ? "/home" : value;
}

/**
 * 로그인 화면 주소. 돌아갈 곳이 기본값(/home)이면 next 를 붙이지 않는다.
 * ?login 은 공개 사이트에서도 "/" 가 홈으로 넘어가지 않고 로그인 화면을 열게 한다 (app/page.tsx).
 */
export function loginUrl(next: string | null | undefined) {
  const path = safeNext(next);
  return path === "/home" ? "/?login" : `/?login&next=${encodeURIComponent(path)}`;
}
