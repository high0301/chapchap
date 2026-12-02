import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";

// 배포용: 루트 레이아웃이 사이트 제목(Settings)을 요청 시점에 읽기 때문에,
// 다른 부분이 모두 정적인 이 화면도 요청 시점에 그린다는 표시(Connection)를 둔다.
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="label-caps text-[13px] text-muted">404</p>
      <p className="text-sm text-ink-soft">페이지를 찾을 수 없습니다.</p>
      <Link href="/" className="text-xs text-muted underline underline-offset-4 hover:text-ink">
        처음으로
      </Link>
      <Suspense>
        <Connection />
      </Suspense>
    </main>
  );
}

async function Connection() {
  await connection();
  return null;
}
