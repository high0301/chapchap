import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { listGalleryImages, listGalleryTags, listLogRefs } from "@/lib/data";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { resolveViewerSpace } from "@/lib/spaces";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { GalleryBoard } from "./gallery-board";

export default function GalleryPage({ searchParams }: PageProps<"/gallery">) {
  return (
    <PageShell title={<SpaceTitle kind="gallery" searchParams={searchParams} />} description="이미지를 올리고 어떤 로그와 이어지는지 골라 두면, 그 로그 제목 옆에서도 볼 수 있습니다. 태그를 누르면 그 태그가 붙은 것만 봅니다.">
      <Suspense fallback={<BoardSkeleton />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("gallery");
  const sp = await searchParams;
  const space = await resolveViewerSpace(viewer, "gallery", sp.s);
  if (!space) return <EmptyState>갤러리 게시판이 없습니다. Settings 의 메뉴에서 만들 수 있습니다.</EmptyState>;
  const [logs, tags] = await Promise.all([listLogRefs(), listGalleryTags(space.id)]);
  // ?log= 로 들어오면 그 로그에 이어진 이미지만, ?tag= 로 들어오면 그 태그가 붙은 이미지만 보여 준다.
  const filter = typeof sp.log === "string" && /^\d{1,9}$/.test(sp.log) ? logs.find((l) => l.id === Number(sp.log)) : undefined;
  const tagFilter =
    !filter && typeof sp.tag === "string" && /^\d{1,9}$/.test(sp.tag) ? tags.find((t) => t.id === Number(sp.tag)) : undefined;
  // 가리기(미리보기 필터)를 볼 수 없는 방문자에게는 그 게시물을 아예 빼고 보여 준다.
  const images = await listGalleryImages(space.id, { logId: filter?.id, tagId: tagFilter?.id, hideBlurred: !viewer.showBlurred });
  return (
    <ResetOnNavigate>
      <ReadOnlyProvider value={viewer.readOnly}>
        <GalleryBoard
          key={space.id}
          spaceId={space.id}
          images={images}
          logs={logs}
          tags={tags}
          meId={viewer.actorId}
          filter={filter ?? null}
          tagFilter={tagFilter ?? null}
        />
      </ReadOnlyProvider>
    </ResetOnNavigate>
  );
}

// 불러오는 동안 실제 배치(올리기 칸 + 태그 줄 + 벽돌 배치)와 같은 틀을 보여 줘서, 다 불러와도 화면이 튀지 않는다.
const SKELETON_RATIOS = ["4/3", "3/4", "1/1", "3/2", "4/5", "1/1", "2/3", "4/3"];

function BoardSkeleton() {
  return (
    <>
      <div className="flex flex-wrap items-start gap-6 box-soft p-5">
        <div className="size-32 shrink-0 rounded-lg bg-wash/70" />
        <div className="h-76 min-w-[16rem] flex-1" />
        <div className="h-10 w-22 self-end" />
      </div>
      <div className="mt-10 flex gap-1.5">
        {["w-11", "w-14", "w-12"].map((w) => (
          <div key={w} className={`h-7 rounded-full bg-wash ${w}`} />
        ))}
      </div>
      <ul className="mt-10 columns-2 gap-4 sm:columns-3 xl:columns-4">
        {SKELETON_RATIOS.map((ratio, i) => (
          <li key={i} style={{ aspectRatio: ratio }} className="mb-4 break-inside-avoid box-soft bg-wash/40" />
        ))}
      </ul>
    </>
  );
}
