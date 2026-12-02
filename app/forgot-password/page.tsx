import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthLayout } from "@/app/components/page-shell";
import { ResetForm } from "./reset-form";

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title={"Reset password"}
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
  if (await getCurrentUser()) redirect("/home");
  return <ResetForm />;
}
