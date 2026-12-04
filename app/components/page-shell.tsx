import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";
import { menuTarget } from "@/lib/site-settings-shared";
import { resolveSpace, spaceName, type SpaceKind } from "@/lib/spaces";

/** 사이드바 오른쪽의 일반 페이지 틀: 스크롤 영역 + 대문자 제목 (+ 설명, 오른쪽 동작 버튼). */
export function PageShell({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="thin-scroll relative min-h-0 flex-1 overflow-y-auto px-5 py-8 md:px-14 md:py-14">
      <header className="mb-10 flex items-end justify-between gap-4">
        <div>
          <h1 className="label-caps text-[13px] text-muted">{title}</h1>
          {description && <p className="mt-2 text-xs text-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      {children}
    </main>
  );
}

/** 로그인 / 회원가입처럼 화면 가운데 좁은 칸 하나만 있는 페이지 */
export function AuthLayout({ title, footer, children }: { title: ReactNode; footer: ReactNode; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="w-full max-w-[360px]">
        <h1 className="label-caps mb-14 text-center text-[13px] text-ink">{title}</h1>
        {children}
        <div className="mt-10 text-center text-xs text-muted">{footer}</div>
      </div>
    </main>
  );
}

/** Settings 에서 정한 사이트 제목 (배포용). 요청 시점에 읽으므로 나머지 화면은 먼저 그려진다. */
export function SiteTitle() {
  return (
    <Suspense fallback={<span className="invisible">·</span>}>
      <SiteTitleText />
    </Suspense>
  );
}

async function SiteTitleText() {
  await connection();
  return (await getSiteSettings()).title;
}

type SP = Promise<Record<string, string | string[] | undefined>>;

/**
 * 게시판 화면 제목 = 그 게시판 이름 (배포용, Settings 메뉴에서 정한다).
 * 목록 화면은 searchParams 의 ?s= 로, 글 화면은 spaceId(글이 속한 게시판)로 어느 게시판인지 안다.
 * 읽는 동안은 기본 이름 자리를 보이지 않게 잡아 둔다 (기본 이름이 잠깐 보였다 바뀌지 않게).
 */
export function SpaceTitle({ kind, searchParams, spaceId }: { kind: SpaceKind; searchParams?: SP; spaceId?: Promise<number | null> }) {
  return (
    <Suspense fallback={<span className="invisible">{menuTarget(kind).label}</span>}>
      <SpaceTitleText kind={kind} searchParams={searchParams} spaceId={spaceId} />
    </Suspense>
  );
}

async function SpaceTitleText({ kind, searchParams, spaceId }: { kind: SpaceKind; searchParams?: SP; spaceId?: Promise<number | null> }) {
  await connection();
  const raw = spaceId ? String((await spaceId) ?? "") : searchParams ? (await searchParams).s : undefined;
  const space = await resolveSpace(kind, raw);
  return space ? spaceName(space) : menuTarget(kind).label;
}
