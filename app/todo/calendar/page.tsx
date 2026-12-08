import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCalendar, getCalendarMembers } from "@/lib/calendar";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { CalendarBoard, CalendarHeader } from "./calendar-board";

export const metadata: Metadata = { title: "캘린더" };

export default function CalendarPage({ searchParams }: PageProps<"/todo/calendar">) {
  return (
    // 투두처럼 바깥 틀은 고정하고 안쪽만 스크롤한다
    <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <Suspense fallback={<CalendarHeader />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** ?u=<username> 이면 그 회원의 캘린더를 구경만 한다. 없거나 나면 내 캘린더. */
async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // 로그인 확인(쿠키)을 먼저 기다려야 요청 때 그리는 페이지가 된다.
  // DB 조회를 같이 시작하면 빌드 때 미리 그리면서 DB 에 접속하려다 실패한다(빌드 환경엔 DATABASE_URL 이 없다).
  const user = await requireUser();
  const [sp, members] = await Promise.all([searchParams, getCalendarMembers()]);
  const u = typeof sp.u === "string" ? sp.u : null;
  const owner = u && u !== user.username ? members.find((m) => m.username === u) : members.find((m) => m.id === user.id);
  if (!owner) notFound();
  const data = await getCalendar(owner.id);
  const mine = owner.id === user.id;
  return (
    <ResetOnNavigate>
      <CalendarBoard key={owner.id} initial={data} owner={owner} members={members} meId={user.id} readOnly={!mine} />
    </ResetOnNavigate>
  );
}
