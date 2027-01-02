import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { BOARD_CATEGORY_MAX, type WorldLink } from "@/lib/types";
import { maskSecret, SECRET_TITLE } from "@/lib/secret";
import { listWorldCategories, listWorldLinks, listWorldPosts, listWorldRealms, listWorldTags } from "@/lib/world";
import { ButtonLink } from "@/app/components/button";
import { CategoryBar } from "@/app/components/category-bar";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { resolveSpace, resolveViewerSpace } from "@/lib/spaces";
import { MemberOnly } from "@/app/components/member-only";
import { getThumbList } from "@/lib/thumbs";
import { ThumbColsButton } from "@/app/components/thumb-cols";
import { ReadOnlyProvider } from "@/app/components/read-only";
import {
  addWorldCategory,
  addWorldRealm,
  deleteWorldCategory,
  deleteWorldRealm,
  renameWorldCategory,
  renameWorldRealm,
} from "./actions";
import { VIEWS, type View } from "./view-keys";
import { WorldViews } from "./views";

export default function WorldPage({ searchParams }: PageProps<"/world">) {
  return (
    <PageShell
      title={<SpaceTitle kind="world" searchParams={searchParams} />}
      description="세계관 설정·인물·기록을 모아 두는 게시판입니다."
      actions={
        // 방문자(읽기 전용)에게는 글쓰기 버튼을 보이지 않는다
        <Suspense fallback={null}>
          <Cols searchParams={searchParams} />
          <MemberOnly>
            <NewButton searchParams={searchParams} />
          </MemberOnly>
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <PostList searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;

/** 새 글은 지금 보고 있는 게시판에 */
async function NewButton({ searchParams }: { searchParams: SP }) {
  const space = await resolveSpace("world", (await searchParams).s);
  if (!space) return null;
  return (
    <ButtonLink href={`/world/new?s=${space.id}`} variant="solid" size="md">
      새 글
    </ButtonLink>
  );
}

/** 섬네일 리스트일 때만: 1열 / 2열 전환 (방문자도 쓴다) */
async function Cols({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("world");
  const space = await resolveViewerSpace(viewer, "world", (await searchParams).s);
  const state = space && (await getThumbList(space.id));
  return state && <ThumbColsButton state={state} />;
}

const idParam = (v: string | string[] | undefined) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : undefined);

async function PostList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("world");
  const sp = await searchParams;
  const space = await resolveViewerSpace(viewer, "world", sp.s);
  if (!space) return <EmptyState>월드 게시판이 없습니다. Settings 의 메뉴에서 만들 수 있습니다.</EmptyState>;
  const [realms, categories, tags] = await Promise.all([
    listWorldRealms(space.id),
    listWorldCategories(space.id),
    listWorldTags(space.id),
  ]);
  // ?realm= / ?category= / ?tag= / ?q= 로 거르고 ?view= 로 보기를 바꾼다. 함께 쓸 수 있다.
  const realm = realms.find((r) => r.id === idParam(sp.realm));
  const category = categories.find((c) => c.id === idParam(sp.category));
  const tag = tags.find((t) => t.id === idParam(sp.tag));
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  // 중요도·연관성 보기는 세계를 하나 골랐을 때만 쓴다. 전체에서는 목록으로 본다.
  const view: View = (realm && VIEWS.find((v) => v.key === sp.view)?.key) || "grid";
  // 보기는 화면에서 바로 바꾸므로, 세계를 골랐으면 연관성 보드의 선도 미리 받아 둔다.
  const [posts, links] = await Promise.all([
    listWorldPosts(space.id, { realmId: realm?.id, categoryId: category?.id, tagId: tag?.id, q }).then((list) =>
      maskSecret("world", list, () => ({ title: SECRET_TITLE, excerpt: "", thumb: null, thumbId: null, tags: [], memoCount: 0 })),
    ),
    realm ? listWorldLinks(space.id) : Promise.resolve([] as WorldLink[]),
  ]);

  /** 지금 조건에서 일부만 바꾼 주소의 query (빈 값은 뺀다) */
  const query = (next: Partial<Record<"s" | "realm" | "category" | "view", number | string | null>>) => {
    const cur = { s: space.id, realm: realm?.id, category: category?.id, tag: tag?.id, q: q || null, view: view === "grid" ? null : view };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...cur, ...next })) if (v != null && v !== "") p.set(k, String(v));
    return p.toString();
  };
  const filters = { space: space.id, realm: realm?.id, category: category?.id, tag: tag?.id, q };

  return (
    <ReadOnlyProvider value={viewer.readOnly}>
      <div className="flex items-baseline gap-4">
        <span className="w-14 shrink-0 text-[11px] text-muted">세계</span>
        <CategoryBar
          label="세계의 분류"
          param="realm"
          query={query({ realm: null })}
          categories={realms}
          currentId={realm?.id ?? null}
          basePath="/world"
          actions={{ add: addWorldRealm.bind(null, space.id), rename: renameWorldRealm, remove: deleteWorldRealm }}
          maxLength={BOARD_CATEGORY_MAX}
          deleteMessage="이 분류였던 글은 지워지지 않고 분류 없음으로 남습니다. 글끼리의 연결도 남습니다."
        />
      </div>
      <div className="-mt-5 flex items-baseline gap-4">
        <span className="w-14 shrink-0 text-[11px] text-muted">카테고리</span>
        <CategoryBar
          query={query({ category: null })}
          categories={categories}
          currentId={category?.id ?? null}
          basePath="/world"
          actions={{ add: addWorldCategory.bind(null, space.id), rename: renameWorldCategory, remove: deleteWorldCategory }}
          maxLength={BOARD_CATEGORY_MAX}
          deleteMessage="이 카테고리였던 글은 지워지지 않고 카테고리 없음으로 남습니다."
        />
      </div>

      {/* 조건이 바뀌면 보기 상태를 주소의 값으로 새로 시작한다 */}
      <WorldViews
        key={JSON.stringify([filters, view])}
        posts={posts}
        links={links}
        tags={tags}
        filters={filters}
        initialView={view}
        canSwitch={!!realm}
        thumbs={await getThumbList(space.id)}
      />
    </ReadOnlyProvider>
  );
}
