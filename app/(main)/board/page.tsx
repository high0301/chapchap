import { Suspense } from "react";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { listBoardCategories, listBoardPosts, listBoardTags } from "@/lib/board";
import { maskSecret, SECRET_TITLE } from "@/lib/secret";
import { CHAT_FORMATS } from "@/lib/chat-parse";
import { cx } from "@/lib/cx";
import { clampPage, LIST_PAGE_SIZE, pageCount, pageSlice } from "@/lib/gallery-paging";
import { dayKey } from "@/lib/time";
import { BOARD_CATEGORY_MAX, BOARD_TAG_MAX } from "@/lib/types";
import { ButtonLink, buttonClass } from "@/app/components/button";
import { CategoryBar, EditButton } from "@/app/components/category-bar";
import { EmptyState } from "@/app/components/empty-state";
import { Pager } from "@/app/components/pager";
import { ExportButton } from "@/app/components/export/export-button";
import { PageShell, SpaceTitle } from "@/app/components/page-shell";
import { resolveSpace, resolveViewerSpace } from "@/lib/spaces";
import { MemberOnly } from "@/app/components/member-only";
import { getThumbList } from "@/lib/thumbs";
import { ThumbColsButton } from "@/app/components/thumb-cols";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { LockMark } from "@/app/components/secret";
import { ThumbList, ThumbRow } from "@/app/components/thumb-list";
import { addBoardCategory, deleteBoardCategory, renameBoardCategory, renameBoardTag } from "./actions";

export default function BoardPage({ searchParams }: PageProps<"/board">) {
  return (
    <PageShell
      title={<SpaceTitle kind="board" searchParams={searchParams} />}
      description="주고받은 대화(썰)을 백업해 두는 게시판입니다."
      actions={
        // 방문자(읽기 전용)에게는 글쓰기 버튼을 보이지 않는다
        <Suspense fallback={null}>
          <Cols searchParams={searchParams} />
          <MemberOnly>
            <Actions searchParams={searchParams} />
          </MemberOnly>
        </Suspense>
      }
    >
      <Suspense fallback={<ListSkeleton />}>
        <PostList searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;

/** 내보내기·새 글: 이 게시판의 글만 내보내고, 새 글도 이 게시판에 올린다 */
async function Actions({ searchParams }: { searchParams: SP }) {
  const space = await resolveSpace("board", (await searchParams).s);
  if (!space) return null;
  // 내보내기는 이 게시판의 글만 고르게 한다 (LOG 와 같다)
  const ids = (await listBoardPosts(space.id)).map((p) => p.id);
  return (
    <>
      <ExportButton kind="board" ids={ids} className={buttonClass({ variant: "subtle", size: "md" })}>
        내보내기
      </ExportButton>
      <ButtonLink href={`/board/new?s=${space.id}`} variant="solid" size="md">
        새 글
      </ButtonLink>
    </>
  );
}

/** 섬네일 리스트일 때만: 1열 / 2열 전환 (방문자도 쓴다) */
async function Cols({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("board");
  const space = await resolveViewerSpace(viewer, "board", (await searchParams).s);
  const state = space && (await getThumbList(space.id));
  return state && <ThumbColsButton state={state} />;
}

const idParam = (v: string | string[] | undefined) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : undefined);

async function PostList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("board");
  const sp = await searchParams;
  const space = await resolveViewerSpace(viewer, "board", sp.s);
  if (!space) return <EmptyState>아카이브 게시판이 없습니다. Settings 의 메뉴에서 만들 수 있습니다.</EmptyState>;
  const [categories, tags] = await Promise.all([listBoardCategories(space.id), listBoardTags(space.id)]);
  // ?category= / ?tag= 로 들어오면 거른다. 둘을 함께 쓸 수도 있다.
  const category = categories.find((c) => c.id === idParam(sp.category));
  const tag = tags.find((t) => t.id === idParam(sp.tag));
  const posts = await maskSecret("board", await listBoardPosts(space.id, { categoryId: category?.id, tagId: tag?.id }), () => ({
    title: SECRET_TITLE,
    tags: [],
    memoCount: 0,
    thumbId: null,
  }));
  const thumbs = await getThumbList(space.id);
  // 10개가 넘으면 ?page= 로 쪽을 나눈다. 카테고리·태그를 바꾸면 1쪽부터.
  const page = clampPage(idParam(sp.page) ?? 1, posts.length, LIST_PAGE_SIZE);
  const pages = pageCount(posts.length, LIST_PAGE_SIZE);
  const listHref = (tagId: number | null, p = 1) => {
    const q = new URLSearchParams({ s: String(space.id) });
    if (category) q.set("category", String(category.id));
    if (tagId !== null) q.set("tag", String(tagId));
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `/board?${s}` : "/board";
  };
  const tagHref = (tagId: number | null) => listHref(tagId);

  return (
    <ReadOnlyProvider value={viewer.readOnly}>
      <CategoryBar
        categories={categories}
        currentId={category?.id ?? null}
        basePath="/board"
        query={`s=${space.id}`}
        actions={{ add: addBoardCategory.bind(null, space.id), rename: renameBoardCategory, remove: deleteBoardCategory }}
        maxLength={BOARD_CATEGORY_MAX}
        deleteMessage="이 카테고리였던 게시물은 지워지지 않고 카테고리 없음으로 남습니다."
      />
      {tags.length > 0 && (
        <nav aria-label="태그로 거르기" className="-mt-4 mb-8 flex flex-wrap items-center gap-1.5 text-[12px]">
          <Chip href={tagHref(null)} on={!tag}>
            모든 태그
          </Chip>
          {tags.map((t) => (
            <Chip key={t.id} href={tagHref(t.id)} on={tag?.id === t.id}>
              #{t.name}
            </Chip>
          ))}
          <EditButton categories={tags} actions={{ rename: renameBoardTag }} maxLength={BOARD_TAG_MAX} label="태그" />
        </nav>
      )}

      {posts.length === 0 ? (
        <EmptyState>{category || tag ? "조건에 맞는 게시물이 없습니다." : "아직 올린 대화가 없습니다."}</EmptyState>
      ) : thumbs ? (
        <ThumbList state={thumbs}>
          {pageSlice(posts, page, LIST_PAGE_SIZE).map((p) => (
            <ThumbRow key={p.id} href={`/board/${p.id}`} item={{ ...p, date: dayKey(p.createdAt) }} />
          ))}
        </ThumbList>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {pageSlice(posts, page, LIST_PAGE_SIZE).map((p) => (
            <li key={p.id} className="-mx-3 rounded-lg px-3 transition-colors hover:bg-wash">
              <Link href={`/board/${p.id}`} className="group flex items-center gap-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {p.category && <span className="mr-2 rounded-md bg-wash px-1.5 py-0.5 text-[11px] font-medium text-ink-soft">{p.category.name}</span>}
                    {p.secret && <LockMark className="mr-1.5 text-muted" />}
                    <span className={cx(p.locked && "text-muted")}>{p.title}</span>
                    {p.commentCount > 0 && <span className="ml-2 text-xs text-muted tabular-nums">[{p.commentCount}]</span>}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted tabular-nums">
                    {dayKey(p.createdAt)} · {p.authorName ?? "알 수 없음"}
                    {p.memoCount > 0 && ` · 메모 ${p.memoCount}`}
                    {p.tags.length > 0 && <span className="ml-2">{p.tags.map((t) => `#${t.name}`).join(" ")}</span>}
                  </p>
                </div>
                <span className="label-caps shrink-0 text-[10px] text-muted">
                  {CHAT_FORMATS.find((f) => f.value === p.format)?.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <Pager
          page={page}
          pages={pages}
          total={posts.length}
          size={LIST_PAGE_SIZE}
          label="아카이브 쪽"
          href={(p) => listHref(tag?.id ?? null, p)}
        />
      )}
    </ReadOnlyProvider>
  );
}

function Chip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={cx(
        "rounded-full border px-2.5 py-1 transition-colors",
        on ? "border-transparent bg-ink text-paper" : "border-transparent bg-wash hover:bg-line-soft",
      )}
    >
      {children}
    </Link>
  );
}

function ListSkeleton() {
  return (
    <ul className="flex flex-col gap-1.5">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-14 rounded-lg bg-wash/60" />
      ))}
    </ul>
  );
}
