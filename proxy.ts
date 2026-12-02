import { NextResponse, type NextRequest } from "next/server";
import { loginUrl, PATH_HEADER } from "@/lib/next-path";

// 방문자(읽기 전용)도 들어올 수 있는 경로. 어느 메뉴를 열어 줄지는 각 페이지가 설정을 보고 정한다.
// 공개 사이트(Settings → Public Site)면 쿠키 없이도 들어오므로 여기서는 막지 않고, 각 페이지의 requireViewer 가
// DB 설정을 보고 로그인 화면으로 보낼지 정한다. (쿠키만 보는 이 1차 차단은 어차피 가짜 쿠키로 넘을 수 있다)
const VISITOR_PATHS = /^\/(home|log|profile|board)(\/|$)/;

// 쿠키 유무만 보는 1차 차단. 실제 세션 검증은 각 페이지/API 에서 DB 로 한다.
// 로그인 화면으로 보낼 때는 원래 주소를 ?next= 로 넘겨 로그인 뒤 그리로 돌아간다.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  const visitor = VISITOR_PATHS.test(request.nextUrl.pathname);
  if (!request.cookies.has("rp_session") && !visitor) {
    return NextResponse.redirect(new URL(loginUrl(path), request.url));
  }
  // 쿠키는 있는데 세션이 만료된 경우 requireUser 가 같은 주소로 돌려보낼 수 있게 경로를 넘긴다.
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/home", "/log/:path*", "/profile/:path*", "/characters/:path*", "/todo/:path*", "/board/:path*"],
};
