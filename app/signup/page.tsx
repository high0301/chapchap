import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { hasAnyUser } from "@/lib/site-secrets";
import { isSignupFull } from "@/lib/signup";
import { AuthLayout } from "@/app/components/page-shell";
import { SignupForm } from "./signup-form";

export default function SignupPage() {
  return (
    <AuthLayout
      title={"Sign up"}
      footer={
        <Link href="/" className="text-ink underline underline-offset-4">
          로그인
        </Link>
      }
    >
      <Suspense fallback={null}>
        <Content />
      </Suspense>
    </AuthLayout>
  );
}

async function Content() {
  // 환경변수를 빌드 시점이 아니라 요청 시점에 읽는다 (Railway 는 런타임에 주입).
  await connection();
  if (await getCurrentUser()) return <SignupForm loggedIn needCode={false} />;
  if (await isSignupFull()) {
    return <p className="text-center text-sm text-muted">지금은 가입을 받지 않습니다.</p>;
  }
  // 첫 가입자는 사이트 주인이라 코드 없이 가입한다. 그다음부터는 주인이 설정 화면에서 알려 준 초대 코드가 필요하다.
  const first = !(await hasAnyUser());
  return <SignupForm loggedIn={false} needCode={!first} />;
}
