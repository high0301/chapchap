import { Suspense } from "react";
import { notFound } from "next/navigation";
import { resolveSpace } from "@/lib/spaces";
import { requireUser } from "@/lib/auth";
import { listBoardCategories, listBoardTags } from "@/lib/board";
import { logPickerOptions } from "@/lib/log-links";
import { secretPostsEnabled } from "@/lib/secret";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { SecretEnabledProvider } from "@/app/components/secret";
import { StickySectionBar } from "@/app/components/section-nav";
import { boardFormSections } from "../form-sections";
import { createBoardPost } from "../actions";
import { BoardForm } from "../board-form";

export default function NewBoardPostPage({ searchParams }: PageProps<"/board/new">) {
  return (
    <PageShell title="New Post">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  // ?s= 의 게시판에 올린다 (없으면 기본 아카이브)
  const space = await resolveSpace("board", (await searchParams).s);
  if (!space) notFound();
  const [categories, tags, logOptions, secret, thumb] = await Promise.all([
    listBoardCategories(space.id),
    listBoardTags(space.id),
    logPickerOptions(),
    secretPostsEnabled(),
    thumbFieldOf("board", { spaceId: space.id }),
  ]);
  return (
    <ResetOnNavigate>
      {/* 폼이 길어서 칸 이동 탭을 스크롤 영역 위에 붙여 둔다 */}
      <StickySectionBar sections={boardFormSections({ secret, thumb: !!thumb })} />
      <SecretEnabledProvider value={secret}>
        <BoardForm
          action={createBoardPost.bind(null, space.id)}
          initial={{ title: "", format: null, raw: "", speakers: [], category: null, tags: [], links: [], logs: [] }}
          categories={categories}
          tags={tags}
          logOptions={logOptions}
          submitLabel="올리기"
          cancelHref={`/board?s=${space.id}`}
          thumb={thumb}
        />
      </SecretEnabledProvider>
    </ResetOnNavigate>
  );
}
