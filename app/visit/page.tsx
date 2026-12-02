import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getVisitorSettings } from "@/lib/visitor";
import { AuthLayout } from "@/app/components/page-shell";
import { VisitForm } from "./visit-form";

// 방문자 입장: 방문자 코드를 입력하면 읽기 전용으로 둘러본다.
export default function VisitPage() {
  return (
    <AuthLayout
      title={"Visitor"}
      footer={
        <Link href="/" className="text-ink underline underline-offset-4">
          회원 로그인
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
  if (await getViewer()) redirect("/home");
  if (!(await getVisitorSettings()).code) {
    return <p className="text-center text-sm text-muted">지금은 방문자를 받지 않습니다.</p>;
  }
  return <VisitForm />;
}
