"use client";

import { usePathname } from "next/navigation";
import { loginUrl } from "@/lib/next-path";

/**
 * 공개 사이트에서 회원이 로그인하러 가는 버튼. 로그인 뒤 지금 보던 화면으로 돌아온다.
 *
 * <Link> 가 아니라 새로 불러오는 <a> 를 쓴다. 공개 사이트에서 로그아웃하면 "/" → "/home" 으로 넘어가는데,
 * 라우터가 그때의 "/" 화면(홈으로 넘기는 결과)을 붙잡아 두어서, 같은 "/" 인 /?login 으로 화면 전환하면
 * 다시 홈으로 튕겼다 (두 번째 클릭에서야 넘어갔다).
 */
export function LoginLink({ className }: { className?: string }) {
  return (
    <a href={loginUrl(usePathname())} className={className}>
      Login
    </a>
  );
}
