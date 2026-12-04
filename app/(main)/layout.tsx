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
import { LoginLink } from "./login-link";
import { NavLinks, NavLinksView } from "./nav-links";
import { PushToggle } from "./push-toggle";
import { SoundToggle } from "./sound-toggle";
import { SubMenu } from "./sub-menu";
import { TodoFab } from "./todo-fab";
import { VersionPopup } from "./version-popup";
import { UpdateDonePopup } from "./update-done-popup";
import { getVersionNotice } from "@/lib/version-notice";

/*
  배포용 레이아웃: 사이드바는 화면 위에 떠 있는 둥근 상자다.
  - 데스크톱: 왼쪽 위에 세로로 떠 있고, 본문은 그 폭만큼(SIDEBAR_GUTTER) 왼쪽 여백을 둬서 겹치지 않는다.
  - 모바일: 위쪽에 가로로 떠 있는 메뉴 줄이고, 본문은 그 높이만큼 위 여백을 둔다.
  부가 메뉴(캐릭터, 설정, 알림, 효과음, 로그아웃)는 떠 있는 버튼(SubMenu)에서 연다. 데스크톱은 왼쪽 아래, 모바일은 위쪽 메뉴 줄 오른쪽 끝.
*/
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    // 사이트 바깥 틀은 스크롤하지 않는다. 스크롤은 안쪽 본문 영역에서만 생긴다.
    // relative 로 두어 안쪽의 absolute 요소(sr-only 파일 입력 등)가 바깥으로 빠져나가 문서를 늘리지 않게 한다.
    <div className="relative h-dvh overflow-hidden">
      <aside
        className={
          "fixed z-40 flex items-center gap-3 rounded-xl border border-border bg-background/85 shadow-lg backdrop-blur-md " +
          // 모바일: 위쪽 가로 줄
          "top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 left-3 h-14 px-3 " +
          // 데스크톱: 왼쪽 위 세로 상자. 아래쪽 부가 메뉴 버튼(4rem)과 겹치지 않게 높이를 묶는다.
          "md:top-4 md:right-auto md:bottom-auto md:left-4 md:h-auto md:max-h-[calc(100dvh-6.5rem)] md:w-44 md:flex-col md:items-stretch md:gap-6 md:px-3 md:py-5"
        }
      >
        <Link
          href="/home"
          aria-label="Home"
          title="Home"
          className="flex shrink-0 items-center justify-center text-ink transition-opacity hover:opacity-60 md:py-1"
        >
          {/* 로고: app/theme.css · /site-theme.css 의 .site-logo (Settings 에서 바꾼다) */}
          <span aria-hidden className="site-logo size-7 md:size-9" />
        </Link>
        {/* 모바일은 항목이 많으면 가로로 밀어서 본다(swiper, nav-links.tsx). 오른쪽 끝은 부가 메뉴 버튼 자리라 흐리게 한다. */}
        <div className="min-w-0 flex-1 overflow-hidden max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-56px),transparent)] md:overflow-y-auto">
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

      {/* 본문: 떠 있는 사이드바만큼 여백을 둔다 (모바일 위 5.5rem, 데스크톱 왼쪽 13rem) */}
      <div className="relative flex h-full min-h-0 min-w-0 flex-col pt-[calc(env(safe-area-inset-top)+5.25rem)] md:pt-0 md:pl-52">
        {children}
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
  const [spaces, defaults, viewer] = await Promise.all([listSpaces(), defaultSpaces(), getViewer()]);
  const items = spaces
    .filter((s) => !s.hidden && (!viewer || canViewSpace(viewer, s.id)))
    .map((s) => ({
      href: spaceHref(s, defaults),
      label: spaceName(s),
      // 같은 종류 게시판이 여럿이면 ?s= 로 어느 것이 지금 화면인지 가린다
      base: menuTarget(s.kind).href,
      spaceId: s.id,
      isDefault: defaults.get(s.kind) === s.id,
    }));
  return <NavLinks group="main" items={items} />;
}

/** 메뉴를 읽는 동안 자리만 잡아 둔다 (기본 이름이 잠깐 보였다 바뀌지 않게) */
function NavSkeleton() {
  return (
    <div className="flex items-center gap-1 md:flex-col md:items-stretch" aria-hidden>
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

/** 글 속 :이름: 을 바로 그림으로 보이도록 커스텀 이모지 목록을 화면에 미리 넣어 둔다. */
async function EmojiSeed() {
  if (!(await getViewer())) return null;
  return <CustomEmojiSeed emojis={await listCustomEmojis()} />;
}
