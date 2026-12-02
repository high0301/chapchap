import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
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
      <Suspense fallback={<LoginForm />}>
        <RedirectIfSignedIn searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

// ?next= 는 로그인 화면으로 오기 전 주소다 (proxy.ts). 로그인 뒤 그리로 돌아간다.
async function RedirectIfSignedIn({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  if (await getCurrentUser()) redirect(safeNext((await searchParams).next));
  return <LoginForm />;
}
