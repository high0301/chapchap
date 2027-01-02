import { Suspense } from "react";
import { notFound } from "next/navigation";
import { resolveSpace } from "@/lib/spaces";
import { requireUser } from "@/lib/auth";
import { listAllCharacters, listLogCategories, listLogRefs } from "@/lib/data";
import { todayInSeoul } from "@/lib/time";
import { secretPostsEnabled } from "@/lib/secret";
import { createLog } from "../actions";
import { LogForm } from "../log-form";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { StickySectionBar } from "@/app/components/section-nav";
import { logFormSections } from "../form-sections";

export default function NewLogPage({ searchParams }: PageProps<"/log/new">) {
  return (
    <PageShell title="New Log">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  // ?s= 의 게시판에 만든다 (없으면 기본 로그 게시판)
  const space = await resolveSpace("log", (await searchParams).s);
  if (!space) notFound();
  const [characters, logs, categories, secret, thumb] = await Promise.all([
    listAllCharacters(),
    listLogRefs(space.id),
    listLogCategories(space.id),
    secretPostsEnabled(),
    thumbFieldOf("log", { spaceId: space.id }),
  ]);
  return (
    <ResetOnNavigate>
      {/* 폼이 길어서 칸 이동 탭을 스크롤 영역 위에 붙여 둔다 */}
      <StickySectionBar sections={logFormSections({ script: true, secret, bgm: true, thumb: !!thumb })} />
      <SecretEnabledProvider value={secret}>
        <LogForm
          action={createLog.bind(null, space.id)}
          characters={characters}
          logs={logs}
          categories={categories}
          myUserId={user.id}
          initial={{ logDate: todayInSeoul(), title: null, characterIds: characters.filter((c) => c.ownerId === user.id).map((c) => c.id) }}
          submitLabel="만들기"
          cancelHref={`/log?s=${space.id}`}
          script={{ info: null }}
          bgm
          thumb={thumb}
        />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
