import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canView, requireViewer } from "@/lib/auth";
import { requireItemAccess } from "@/lib/spaces";
import { getLog, listBookmarkedPosts, listCharacterImages, listLogGallery, listPosts, maxRev } from "@/lib/data";
import { listBgm } from "@/lib/bgm";
import { linkedItemsForLog } from "@/lib/log-links";
import { ensurePersonalPages, getSharedRead, listLogPages } from "@/lib/log-pages";
import { getSendKeys } from "@/lib/send-key-server";
import { DEFAULT_SEND_KEYS } from "@/lib/send-key";
import { parseIdParam } from "@/lib/params";
import type { GalleryLogRef } from "@/lib/types";
import { canReadPost, getSecretAccess, getSecretInfo, SECRET_TITLE } from "@/lib/secret";
import { SecretGate } from "@/app/components/secret";
import { Room } from "./room";
import { PageBgm } from "../../page-bgm";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { MemberOnly } from "@/app/components/member-only";
import { ReadOnlyProvider } from "@/app/components/read-only";

export default function LogDetailPage({ params }: PageProps<"/log/[id]">) {
  return (
    <Suspense fallback={<RoomSkeleton />}>
      <RoomLoader params={params} />
    </Suspense>
  );
}

async function RoomLoader({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer("log");
  const id = parseIdParam((await params).id);
  await requireItemAccess(viewer, "log", id);
  // 읽을 수 없는 비밀 로그면 내용을 불러오지 않는다
  if (!(await canReadPost("log", id))) {
    const [info, locked] = await Promise.all([getSecretInfo("log", id), getLog(id)]);
    if (!locked) notFound();
    return (
      <div className="flex flex-1 flex-col justify-center px-5">
        <SecretGate kind="log" id={id} hasPassword={!!info?.hasPassword} backHref={`/log?s=${locked.spaceId}`} />
      </div>
    );
  }
  const found = await getLog(id);
  if (!found) notFound();
  // 앞뒤로 이어진 로그 중 읽을 수 없는 비밀 로그는 제목을 가린다
  const { canRead } = await getSecretAccess();
  const hide = (l: GalleryLogRef | null) => (l && !canRead("log", l.id, !!l.secret) ? { ...l, title: SECRET_TITLE } : l);
  const log = { ...found, prev: hide(found.prev), next: hide(found.next) };

  // rev 를 글 목록보다 "먼저" 읽는다. 그 사이에 올라온 글은 목록에 있든 없든
  // rev 가 더 크므로 클라이언트의 첫 재동기화에서 반드시 받아진다.
  const rev = await maxRev(id);
  // 통합·개인 방식이면 참가자마다 개인 페이지가 있게 해 둔다 (캐릭터가 새로 더해졌을 수 있다).
  if (log.mode === "personal") await ensurePersonalPages(id);
  // 방문자는 가진 캐릭터가 없다. (글쓰기 칸도 보이지 않는다)
  const mine = viewer.kind === "member" ? log.characters.filter((c) => c.ownerId === viewer.user.id) : [];
  const [{ posts, hasMore }, bookmarks, images, gallery, linked, sendKeys, pages, sharedRead, bgm] = await Promise.all([
    // 처음에는 기본 페이지(메인)를 연다. 다른 페이지는 탭을 누를 때 받는다.
    listPosts(id, undefined, null),
    listBookmarkedPosts(id),
    listCharacterImages(mine.map((c) => c.id)),
    listLogGallery(id, !viewer.showBlurred),
    linkedItemsForLog(viewer, id),
    viewer.kind === "member" ? getSendKeys(viewer.user.id) : DEFAULT_SEND_KEYS,
    listLogPages(id),
    // 통합 대화를 어디까지 봤는지 (통합·개인 방식에서 상대가 말을 걸었으면 통합 창부터 연다)
    log.mode === "personal" && viewer.kind === "member" ? getSharedRead(id, viewer.user.id) : 0,
    // 이 로그의 BGM (있으면 이 방에서는 전체 BGM 대신 튼다)
    listBgm({ kind: "log", id }),
  ]);

  return (
    <ResetOnNavigate>
      <PageBgm id={`log:${id}`} label="Log BGM" tracks={bgm} />
      <ReadOnlyProvider value={viewer.readOnly}>
        <Room
          log={log}
          me={{ id: viewer.actorId }}
          myCharacters={mine.map(({ id, name, avatarUrl }) => ({ id, name, avatarUrl, images: images.get(id) ?? [] }))}
          initialPosts={posts}
          initialRev={rev}
          initialHasMore={hasMore}
          initialBookmarks={bookmarks}
          initialPages={pages}
          sharedRead={sharedRead}
          gallery={gallery.filter((g) => canRead("gallery", g.id, g.secret))}
          linked={linked}
          canViewGallery={canView(viewer, "gallery")}
          sendKeys={sendKeys}
        />
      </ReadOnlyProvider>
    </ResetOnNavigate>
  );
}

// 헤더와 글쓰기 칸을 실제 Room 과 같은 틀로 잡아 둬서, 다 불러와도 위아래 선이 움직이지 않는다.
function RoomSkeleton() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="box-soft mx-3 mt-3 flex h-14 items-center rounded-xl bg-paper/90 px-2 md:mx-6 md:mt-4">
        <Link
          href="/log"
          className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-wash hover:text-ink"
          aria-label="로그 목록"
        >
          ←
        </Link>
      </div>
      <div className="flex-1" />
      {/* 방문자에게는 글쓰기 칸이 없으므로 그 자리도 잡지 않는다. */}
      <Suspense fallback={<ComposerSkeleton />}>
        <MemberOnly>
          <ComposerSkeleton />
        </MemberOnly>
      </Suspense>
    </div>
  );
}

function ComposerSkeleton() {
  return (
    <div className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 md:pb-4">
      <div className="box-pop mx-auto flex max-w-[52rem] items-end gap-3 rounded-2xl bg-paper/95 p-3">
        <div className="size-14 shrink-0 box-soft" />
        <div className="min-w-0 flex-1">
          {/* 주사위 줄 + 입력칸 */}
          <div className="mb-2 h-6" />
          <div className="h-28 rounded-xl bg-wash/70" />
        </div>
      </div>
    </div>
  );
}
