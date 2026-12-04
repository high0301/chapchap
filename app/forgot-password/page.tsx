import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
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
  await connection();
  return <ResetForm loggedIn={!!(await getCurrentUser())} />;
}
