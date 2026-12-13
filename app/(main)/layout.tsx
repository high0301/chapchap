import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getViewer, isAnonymous } from "@/lib/auth";
import { menuTarget } from "@/lib/site-settings-shared";
import { canViewSpace, defaultSpaces, listSpaces, spaceHref, spaceName } from "@/lib/spaces";
import { listCustomEmojis } from "@/lib/emojis";
import { CustomEmojiSeed } from "@/app/components/custom-emoji-store";
import { EmojiAutocomplete } from "@/app/components/emoji-autocomplete";
import { MemberOnly } from "@/app/components/member-only";
import { logout } from "../actions";
import { listBgmTracks } from "@/lib/bgm";
import { BgmPlayer } from "./bgm-player";
import { LoginLink } from "./login-link";
import { NavLinks, NavLinksView } from "./nav-links";
import { PushToggle } from "./push-toggle";
import { SoundToggle } from "./sound-toggle";
import { SubMenu } from "./sub-menu";
import { TodoFab } from "./todo-fab";
import { VersionPopup } from "./version-popup";
import { UpdateDonePopup } from "./update-done-popup";
import { getVersionNotice } from "@/lib/version-notice";
import { getSiteSettings, menuIconVersions, pageBgVersions } from "@/lib/site-settings";
import { pageBgAssetKey, pageBgKey, resolvePageBg } from "@/lib/home-design";
import { PageBackground, type BgSpace } from "./page-background";
import { StickerEditButton, Stickers } from "./stickers";

/*
  배포용 레이아웃: 사이드바는 화면 위에 떠 있는 둥근 상자다.
  - 데스크톱: 왼쪽 위에 세로로 떠 있고, 본문은 그 폭만큼(SIDEBAR_GUTTER) 왼쪽 여백을 둬서 겹치지 않는다.
  - 모바일: 위쪽에 가로로 떠 있는 메뉴 줄이고, 본문은 그 높이만큼 위 여백을 둔다.
  부가 메뉴(캐릭터, 설정, 알림, 효과음, 로그아웃)는 떠 있는 버튼(SubMenu)에서 연다. 데스크톱은 왼쪽 아래, 모바일은 위쪽 메뉴 줄 오른쪽 끝.
  데스크톱의 사이드바 위치는 Settings → 테마 세부 편집에서 바꾼다 (site-* 클래스, lib/theme-components.ts layoutCss).
*/
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    // 사이트 바깥 틀은 스크롤하지 않는다. 스크롤은 안쪽 본문 영역에서만 생긴다.
    // relative 로 두어 안쪽의 absolute 요소(sr-only 파일 입력 등)가 바깥으로 빠져나가 문서를 늘리지 않게 한다.
    <div className="relative h-dvh overflow-hidden">
      {/* 배경 이미지 (Settings → Home 의 적용 범위: 메인에만 / 페이지 전체 / 페이지별) */}
      <Suspense fallback={null}>
        <PageBackgroundSlot />
      </Suspense>
      {/* 스티커 장식 (글 뒤·글 앞 두 층, 회원은 부가 메뉴에서 꾸민다) */}
      <Suspense fallback={null}>
        <StickerSlot />
      </Suspense>
      <aside
        className={
          "site-nav fixed z-40 flex items-center gap-3 rounded-xl border border-border bg-background/85 shadow-lg backdrop-blur-md " +
          // 모바일: 위쪽 가로 줄
          "top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 left-3 h-14 px-3 " +
          // 데스크톱: 왼쪽 위 세로 상자. 아래쪽 부가 메뉴 버튼(4rem)과 겹치지 않게 높이를 묶는다.
          "md:top-4 md:right-auto md:bottom-auto md:left-4 md:h-auto md:max-h-[calc(100dvh-6.5rem)] md:w-[var(--site-nav-w,11rem)] md:flex-col md:items-stretch md:gap-6 md:px-3 md:py-5"
        }
      >
        <Link
          href="/home"
          aria-label="Home"
          title="Home"
          className="site-nav-logo flex shrink-0 items-center justify-center text-ink transition-opacity hover:opacity-60 md:py-1"
        >
          {/* 로고: app/theme.css · /site-theme.css 의 .site-logo (Settings 에서 바꾼다). 테마 세부 편집에서 감출 수 있다 (.site-nav-logo) */}
          <span aria-hidden className="site-logo size-7 md:size-9" />
        </Link>
        {/* 모바일은 항목이 많으면 가로로 밀어서 본다(swiper, nav-links.tsx). 오른쪽 끝은 부가 메뉴 버튼 자리라 흐리게 한다. */}
        <div className="site-nav-scroll min-w-0 flex-1 overflow-hidden max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-56px),transparent)] md:overflow-y-auto">
          <Suspense fallback={<NavSkeleton />}>
            <MainNav />
          </Suspense>
        </div>
      </aside>

      <SubMenu>
        <Suspense fallback={null}>
          <UserName />
        </Suspense>
        {/* 캐릭터·설정·알림은 회원만 쓴다 */}
        <Suspense fallback={<NavLinksView group="account" pathname={null} />}>
          <MemberOnly>
            <NavLinks group="account" />
            <StickerEditButton className={`${SUB_MENU_BUTTON} hover:text-ink`} />
          </MemberOnly>
        </Suspense>
        <div className="my-1.5 h-px bg-border" aria-hidden />
        <Suspense fallback={<PushToggle />}>
          <MemberOnly>
            <PushToggle />
          </MemberOnly>
        </Suspense>
        <SoundToggle />
        <div className="my-1.5 h-px bg-border" aria-hidden />
        <Suspense fallback={<LogoutButton>Logout</LogoutButton>}>
          <SignInOut />
        </Suspense>
      </SubMenu>

      {/* 본문: 떠 있는 사이드바만큼 여백을 둔다 (모바일 위 5.5rem, 데스크톱 왼쪽 사이드바 폭 + 2rem. 폭은 테마 세부 편집의 --site-nav-w) */}
      <div className="site-body relative flex h-full min-h-0 min-w-0 flex-col pt-[calc(env(safe-area-inset-top)+5.25rem)] md:pt-0 md:pl-[calc(var(--site-nav-w,11rem)+2rem)]">
        {children}
        {/* BGM 플레이어는 본문 영역 오른쪽 위에 띄운다 (떠 있는 메뉴 줄을 가리지 않게) */}
        <Suspense fallback={null}>
          <BgmSlot />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <MemberOnly>
          <TodoFab />
        </MemberOnly>
      </Suspense>
      <Suspense fallback={null}>
        <EmojiSeed />
      </Suspense>
      <Suspense fallback={null}>
        <VersionNoticeSlot />
      </Suspense>
      <EmojiAutocomplete />
    </div>
  );
}

/** Settings 의 메뉴 구성 (배포용). 요청 시점에 읽는다. 방문자에게는 설정에서 열어 둔 게시판만 보인다. */
async function MainNav() {
  await connection();
  const [spaces, defaults, viewer, icons] = await Promise.all([listSpaces(), defaultSpaces(), getViewer(), menuIconVersions()]);
  const items = spaces
    .filter((s) => !s.hidden && (!viewer || canViewSpace(viewer, s.id)))
    .map((s) => ({
      href: spaceHref(s, defaults),
      label: spaceName(s),
      // 같은 종류 게시판이 여럿이면 ?s= 로 어느 것이 지금 화면인지 가린다
      base: menuTarget(s.kind).href,
      spaceId: s.id,
      isDefault: defaults.get(s.kind) === s.id,
      // Settings → 메뉴에서 올린 아이콘. 테마 세부 편집에서 아이콘 메뉴를 골라야 보인다.
      icon: icons.has(s.id) ? `/menu-icon/${s.id}?v=${icons.get(s.id)}` : undefined,
    }));
  return <NavLinks group="main" items={items} />;
}

/** 페이지마다 깔 배경 이미지 주소를 정해 넘긴다. 어느 페이지인지는 PageBackground 가 주소로 가린다. */
async function PageBackgroundSlot() {
  await connection();
  const [site, spaces, defaults, own] = await Promise.all([getSiteSettings(), listSpaces(), defaultSpaces(), pageBgVersions()]);
  const design = site.home;
  const common = site.homeBgVersion ? `/site-asset/home_bg?v=${site.homeBgVersion}` : null;
  const ownUrls = Object.fromEntries(
    Object.entries(own).map(([page, v]) => [page, `/site-asset/${pageBgAssetKey(page)}?v=${v}`]),
  );
  const keys = [pageBgKey.home, pageBgKey.other, ...spaces.map((s) => pageBgKey.space(s.id))];
  const urls = Object.fromEntries(keys.map((k) => [k, resolvePageBg(design, k, common, ownUrls)]));
  if (!Object.values(urls).some(Boolean)) return null;
  return <PageBackground urls={urls} spaces={bgSpaces(spaces, defaults)} blur={design.bgBlur} dim={design.bgDim} />;
}

/** 지금 페이지를 가리는 데 쓰는 게시판 목록 (배경·스티커) */
function bgSpaces(spaces: Awaited<ReturnType<typeof listSpaces>>, defaults: Awaited<ReturnType<typeof defaultSpaces>>): BgSpace[] {
  return spaces.map((s) => ({
    href: spaceHref(s, defaults),
    base: menuTarget(s.kind).href,
    spaceId: s.id,
    isDefault: defaults.get(s.kind) === s.id,
  }));
}

/** 스티커: 붙인 것이 없고 꾸밀 수도 없는 사람(방문자)에게는 그리지 않는다 */
async function StickerSlot() {
  await connection();
  const [site, spaces, defaults, viewer] = await Promise.all([getSiteSettings(), listSpaces(), defaultSpaces(), getViewer()]);
  const canEdit = viewer?.kind === "member";
  if (!site.stickers.length && !canEdit) return null;
  return <Stickers stickers={site.stickers} spaces={bgSpaces(spaces, defaults)} canEdit={canEdit} />;
}

/** 메뉴를 읽는 동안 자리만 잡아 둔다 (기본 이름이 잠깐 보였다 바뀌지 않게) */
function NavSkeleton() {
  return (
    <div className="site-nav-list flex items-center gap-1 md:flex-col md:items-stretch" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="h-7 w-16 rounded-lg bg-wash/60 md:h-10 md:w-auto" />
      ))}
    </div>
  );
}

/**
 * 공개 사이트에 그냥 들어온 사람에게는 로그인 화면으로 가는 Login 버튼을,
 * 회원·방문자에게는 Logout/Exit 버튼을 보여 준다. (방문자도 같은 동작으로 나간다: 방문자 접속을 끊는다)
 */
async function SignInOut() {
  const viewer = await getViewer();
  if (isAnonymous(viewer)) return <LoginLink className={`${SUB_MENU_BUTTON} hover:text-ink`} />;
  return <LogoutButton>{viewer?.kind === "visitor" ? "Exit" : "Logout"}</LogoutButton>;
}

/** 관리자에게만, 새 버전이 나왔을 때 왼쪽 아래에 알림을, 업데이트를 적용한 뒤 처음 들어오면 완료 팝업을 띄운다. */
async function VersionNoticeSlot() {
  const notice = await getVersionNotice();
  if (!notice) return null;
  return (
    <>
      {notice.latest && <VersionPopup notice={{ current: notice.current, latest: notice.latest }} />}
      <UpdateDonePopup version={notice.current} />
    </>
  );
}

const SUB_MENU_BUTTON =
  "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-secondary";

function LogoutButton({ children }: { children: React.ReactNode }) {
  return (
    <form action={logout}>
      <button className={`${SUB_MENU_BUTTON} hover:text-danger`}>{children}</button>
    </form>
  );
}

async function UserName() {
  const viewer = await getViewer();
  if (!viewer) return null;
  return (
    <div className="mb-1 border-b border-border px-3 pt-1.5 pb-2.5">
      <p className="text-xs text-muted">{viewer.kind === "member" ? "로그인" : "방문 중"}</p>
      <p className="truncate text-sm font-medium">{viewer.kind === "member" ? viewer.user.displayName : "방문자"}</p>
    </div>
  );
}

/**
 * 오른쪽 위 BGM 플레이어. 사이트를 볼 수 있는 사람 누구에게나 나온다.
 * 전체 BGM 이 비어 있어도 두는 것은 로그 방·프로필 화면이 자기 BGM 을 올릴 수 있어서다 (곡이 없으면 숨는다).
 */
async function BgmSlot() {
  if (!(await getViewer())) return null;
  return <BgmPlayer tracks={await listBgmTracks()} />;
}

/** 글 속 :이름: 을 바로 그림으로 보이도록 커스텀 이모지 목록을 화면에 미리 넣어 둔다. */
async function EmojiSeed() {
  if (!(await getViewer())) return null;
  return <CustomEmojiSeed emojis={await listCustomEmojis()} />;
}
