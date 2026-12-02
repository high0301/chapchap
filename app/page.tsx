import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isSitePublic } from "@/lib/visitor";
import { safeNext } from "@/lib/next-path";
import { AuthLayout, SiteTitle } from "@/app/components/page-shell";
import { LoginForm } from "./login-form";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <AuthLayout
      title={<SiteTitle />}
      footer={
        <>
          <Link href="/signup" className="hover:text-ink">
            회원가입
          </Link>
          <span className="mx-3 opacity-40">·</span>
          <Link href="/forgot-password" className="hover:text-ink">
            비밀번호 찾기
          </Link>
          <span className="mx-3 opacity-40">·</span>
          <Link href="/visit" className="hover:text-ink">
            방문자
          </Link>
        </>
      }
    >
      {/* 폼은 한 번만 그린다. 확인이 끝난 뒤 폼을 새로 갈아 끼우면 떠오르는 애니메이션이 다시 돌고 입력한 값도 지워진다. */}
      <LoginForm />
      <Suspense fallback={null}>
        <RedirectIfSignedIn searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

// ?next= 는 로그인 화면으로 오기 전 주소다 (proxy.ts). 로그인 뒤 그리로 돌아간다.
// 공개 사이트면 첫 화면은 홈이다. 로그인 화면은 왼쪽 아래 Login 버튼(?login)이나 회원 전용 화면(?next=)에서만 연다.
// 화면에는 아무것도 그리지 않고, 넘길 곳이 있을 때만 넘긴다.
async function RedirectIfSignedIn({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const params = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(params.next));
  if (params.login === undefined && params.next === undefined && (await isSitePublic())) redirect("/home");
  return null;
}
