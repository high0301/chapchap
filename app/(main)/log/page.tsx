import { Suspense } from "react";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { listLogCategories, listLogs } from "@/lib/data";
import { resolveSpace, resolveViewerSpace } from "@/lib/spaces";
import { maskSecret, SECRET_TITLE } from "@/lib/secret";
import { ButtonLink, buttonClass } from "@/app/components/button";
import { ExportButton } from "@/app/components/export/export-button";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { getThumbList } from "@/lib/thumbs";
import { ThumbColsButton } from "@/app/components/thumb-cols";
import { CategoryBar } from "@/app/components/category-bar";
import { MemberOnly } from "@/app/components/member-only";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { LOG_CATEGORY_MAX } from "@/lib/types";
import { addCategory, deleteCategory, renameCategory } from "./actions";
import { LogGrid } from "./log-grid";
import { LogThumbList } from "./log-thumb-list";

export default function LogListPage({ searchParams }: PageProps<"/log">) {
  return (
    <PageShell
      title={<SpaceTitle kind="log" searchParams={searchParams} />}
      actions={
        // 내보내기·새 로그는 회원만. 방문자에게는 아무것도 보이지 않는다.
        <Suspense fallback={null}>
          <Cols searchParams={searchParams} />
          <MemberOnly>
            <Actions searchParams={searchParams} />
          </MemberOnly>
        </Suspense>
      }
    >
      <Suspense fallback={<GridSkeleton />}>
        <Logs searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;

/** 내보내기·새 로그: 이 게시판의 로그만 내보내고, 새 로그도 이 게시판에 만든다 */
async function Actions({ searchParams }: { searchParams: SP }) {
  const space = await resolveSpace("log", (await searchParams).s);
  if (!space) return null;
  const ids = (await listLogs(space.id)).map((l) => l.id);
  return (
    <>
      <ExportButton ids={ids} className={buttonClass({ variant: "subtle", size: "md" })}>
        EXPORT
      </ExportButton>
      <ButtonLink href={`/log/new?s=${space.id}`} size="md">
        + NEW
      </ButtonLink>
    </>
  );
}

/** 섬네일 리스트일 때만: 1열 / 2열 전환 (방문자도 쓴다) */
async function Cols({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("log");
  const space = await resolveViewerSpace(viewer, "log", (await searchParams).s);
  const state = space && (await getThumbList(space.id));
  return state && <ThumbColsButton state={state} />;
}

async function Logs({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("log");
  const sp = await searchParams;
  const space = await resolveViewerSpace(viewer, "log", sp.s);
  if (!space) return <EmptyState>로그 게시판이 없습니다. Settings 의 메뉴에서 만들 수 있습니다.</EmptyState>;
  const categories = await listLogCategories(space.id);
  // ?category= 로 들어오면 그 카테고리 로그만 보여 준다.
  const current =
    typeof sp.category === "string" && /^\d{1,9}$/.test(sp.category)
      ? categories.find((c) => c.id === Number(sp.category))
      : undefined;
  const logs = await maskSecret("log", await listLogs(space.id, current?.id), () => ({ title: SECRET_TITLE, script: null, noteCount: 0, thumbId: null }));
  const thumbs = await getThumbList(space.id);
  return (
    <ReadOnlyProvider value={viewer.readOnly}>
      <CategoryBar
        categories={categories}
        currentId={current?.id ?? null}
        basePath="/log"
        query={`s=${space.id}`}
        actions={{ add: addCategory.bind(null, space.id), rename: renameCategory, remove: deleteCategory }}
        maxLength={LOG_CATEGORY_MAX}
        deleteMessage="이 카테고리였던 로그는 지워지지 않고 카테고리 없음으로 남습니다."
      />
      {logs.length === 0 ? (
        current ? (
          <EmptyState>이 카테고리의 로그가 없습니다.</EmptyState>
        ) : (
          <EmptyState>
            아직 로그가 없습니다.
            {!viewer.readOnly && (
              <>
                {" "}
                <Link href={`/log/new?s=${space.id}`} className="underline underline-offset-4">
                  새 로그 만들기
                </Link>
              </>
            )}
          </EmptyState>
        )
      ) : thumbs ? (
        <LogThumbList state={thumbs} logs={logs} />
      ) : (
        // 카테고리를 바꾸면 카드가 다시 떠오르도록 새로 마운트한다.
        <LogGrid key={`${space.id}-${current?.id ?? "all"}`} logs={logs} />
      )}
    </ReadOnlyProvider>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-6 md:gap-8">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="aspect-[4/5] box-soft" />
      ))}
    </div>
  );
}
