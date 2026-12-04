import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/app/components/page-shell";
import { ResetCodeIssuer } from "@/app/components/reset-code-issuer";
import { sql } from "@/lib/db";
import { isSuper } from "@/lib/recovery";
import { leaveSuper } from "../recovery-actions";

/** super 계정(Railway 변수로 정한 복구용 계정)만 들어오는 화면. 회원의 1회용 재설정 코드만 만들 수 있다. */
export default function RecoveryPage() {
  return (
    <AuthLayout
      title={"Recovery"}
      footer={
        <form action={leaveSuper}>
          <button type="submit" className="text-ink underline underline-offset-4">
            나가기
          </button>
        </form>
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
  if (!(await isSuper())) redirect("/");
  const users = await sql<{ id: number; username: string; display_name: string }[]>`
    select id, username, display_name from users order by id`;
  return (
    <div className="flex flex-col gap-8">
      <p className="text-xs leading-relaxed text-muted">
        super 계정으로 들어왔습니다. 비밀번호를 잊은 회원의 재설정 코드를 만들어 전해 주세요. 이 화면은 1시간 뒤 닫힙니다.
      </p>
      {users.length ? (
        <ResetCodeIssuer users={users.map((u) => ({ id: u.id, username: u.username, displayName: u.display_name }))} />
      ) : (
        <p className="text-center text-sm text-muted">아직 회원이 없습니다.</p>
      )}
    </div>
  );
}
