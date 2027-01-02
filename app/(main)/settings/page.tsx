import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { cx } from "@/lib/cx";
import { listCustomEmojis } from "@/lib/emojis";
import { listBgmTracks } from "@/lib/bgm";
import { PageShell } from "@/app/components/page-shell";
import { CustomEmojis } from "./custom-emojis";
import { signupCode, signupCodeFromEnv } from "@/lib/site-secrets";
import { InviteCode } from "./invite-code";
import { getSiteSettings, menuIconVersions, pageBgVersions } from "@/lib/site-settings";
import { pageBgKey } from "@/lib/home-design";
import { getVisitorSettings } from "@/lib/visitor";
import { sql } from "@/lib/db";
import { LIST_SPACE_KINDS } from "@/lib/list-type";
import { getSendKeys } from "@/lib/send-key-server";
import { BgmSettings } from "./bgm-settings";
import { ListTypeSettings } from "./list-type-settings";
import { PublicSiteSettings } from "./public-site-settings";
import { RecoverySettings } from "./recovery-settings";
import { SecretSettings } from "./secret-settings";
import { SectionAnchor, StickySectionBar, type PageSection } from "@/app/components/section-nav";
import { SendKeySettings } from "./send-key-settings";
import { VisitorSettingsForm } from "./visitor-settings";
import { SiteSettingsForm } from "./site-settings-form";
import { LogoSettings } from "./logo-settings";
import { OgImageSettings } from "./og-image-settings";
import { MenuSettings } from "./menu-settings";
import { HomeSettings } from "./home-settings";
import { listSpaces, spaceItemCounts, spaceName } from "@/lib/spaces";
import { VersionInfo } from "./version-info";

// 공용: 회원 모두에게 같이 적용되는 설정 / 개인: 내 계정에만 적용되는 설정
const TABS = [
  { key: "common", label: "공용 설정" },
  { key: "personal", label: "개인 설정" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/** 모바일에서는 위에 붙은 줄이 두 줄이라 그만큼 더 띄워 멈춘다 */
function Anchor({ id, children }: { id: string; children: ReactNode }) {
  return (
    <SectionAnchor id={id} className="max-md:scroll-mt-25">
      {children}
    </SectionAnchor>
  );
}

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <PageShell title="Settings" description="사이트 설정 페이지입니다.">
      <Suspense fallback={null}>
        <Tabs searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Tabs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tab: Tab = (await searchParams).tab === "personal" ? "personal" : "common";
  return (
    <>
      {/* 설정이 길어서 종류(공용/개인)와 칸 이동 탭을 스크롤 영역 위에 붙여 둔다 */}
      <StickySectionBar key={tab} sections={SECTIONS[tab]}>
        <nav aria-label="설정 종류" className="seg flex shrink-0 text-xs">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.key === "common" ? "/settings" : `/settings?tab=${t.key}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={cx("px-4 py-2 transition-colors", tab === t.key ? "bg-ink text-paper" : "text-muted hover:text-ink")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </StickySectionBar>
      {tab === "common" ? <CommonSettings /> : <PersonalSettings />}
    </>
  );
}

/** 칸 이동 탭에 나오는 칸 (화면에 놓인 순서대로) */
const SECTIONS: Record<Tab, PageSection[]> = {
  common: [
    { id: "site", label: "Site" },
    { id: "link-preview", label: "Link Preview" },
    { id: "home", label: "Home" },
    { id: "bgm", label: "BGM" },
    { id: "logo", label: "Logo" },
    { id: "menu", label: "Menu" },
    { id: "list-type", label: "List Type" },
    { id: "invite-code", label: "Invite Code" },
    { id: "public-site", label: "Public Site" },
    { id: "visitor", label: "Visitor" },
    { id: "secret-posts", label: "Secret Posts" },
    { id: "custom-emoji", label: "Custom Emoji" },
    { id: "version", label: "Version" },
  ],
  personal: [
    { id: "send-key", label: "Log Send Key" },
    { id: "recovery", label: "Recovery" },
  ],
};

async function CommonSettings() {
  const user = await requireUser();
  const [emojis, code, site, spaces, counts, visitor, icons, pageBgs, bgm] = await Promise.all([
    listCustomEmojis(),
    signupCode(),
    getSiteSettings(),
    listSpaces(),
    spaceItemCounts(),
    getVisitorSettings(),
    menuIconVersions(),
    pageBgVersions(),
    listBgmTracks(),
  ]);
  return (
    <>
      <Anchor id="site">
        <SiteSettingsForm initial={site} />
      </Anchor>
      <Anchor id="link-preview">
        <OgImageSettings version={site.ogImageVersion} />
      </Anchor>
      <Anchor id="home">
        <HomeSettings
          initial={site.home}
          bgVersion={site.homeBgVersion}
          imageVersion={site.homeImageVersion}
          mainText={{ name: site.homeName, text: site.homeText, since: site.homeSince }}
          pages={[
            { key: pageBgKey.home, label: "홈" },
            ...spaces.map((sp) => ({ key: pageBgKey.space(sp.id), label: spaceName(sp) + (sp.hidden ? " (숨김)" : "") })),
            { key: pageBgKey.other, label: "그 밖의 페이지 (캐릭터·설정 등)" },
          ]}
          pageBgVersions={pageBgs}
        />
      </Anchor>
      <Anchor id="bgm">
        <BgmSettings tracks={bgm} />
      </Anchor>
      <Anchor id="logo">
        <LogoSettings version={site.logoVersion} tint={site.logoTint} />
      </Anchor>
      <Anchor id="menu">
        <MenuSettings spaces={spaces.map((sp) => ({ ...sp, count: counts.get(sp.id) ?? 0 }))} icons={Object.fromEntries(icons)} />
      </Anchor>
      <Anchor id="list-type">
        <ListTypeSettings
          spaces={spaces
            .filter((sp) => (LIST_SPACE_KINDS as readonly string[]).includes(sp.kind))
            .map((sp) => ({ id: sp.id, kind: sp.kind, name: spaceName(sp), hidden: sp.hidden, listType: sp.listType }))}
        />
      </Anchor>
      <Anchor id="invite-code">
        <InviteCode code={code} fromEnv={signupCodeFromEnv()} />
      </Anchor>
      <Anchor id="public-site">
        <PublicSiteSettings initial={site.publicSite} />
      </Anchor>
      <Anchor id="visitor">
        <VisitorSettingsForm
          initial={visitor}
          spaces={spaces.map((sp) => ({ id: sp.id, kind: sp.kind, name: spaceName(sp), hidden: sp.hidden }))}
        />
      </Anchor>
      <Anchor id="secret-posts">
        <SecretSettings initial={site.secretPosts} />
      </Anchor>
      <Anchor id="custom-emoji">
        <CustomEmojis emojis={emojis} meId={user.id} />
      </Anchor>
      <Anchor id="version">
        <Suspense fallback={null}>
          <VersionInfo />
        </Suspense>
      </Anchor>
    </>
  );
}

async function PersonalSettings() {
  const user = await requireUser();
  const [rows, sendKeys] = await Promise.all([
    sql<{ id: number; username: string; display_name: string; has_code: boolean }[]>`
      select id, username, display_name, recovery_code_hash is not null as has_code from users order by id`,
    getSendKeys(user.id),
  ]);
  const others = rows
    .filter((r) => r.id !== user.id)
    .map((r) => ({ id: r.id, username: r.username, displayName: r.display_name }));
  return (
    <>
      <Anchor id="send-key">
        <SendKeySettings initial={sendKeys} />
      </Anchor>
      <Anchor id="recovery">
        <RecoverySettings hasCode={rows.some((r) => r.id === user.id && r.has_code)} others={others} />
      </Anchor>
    </>
  );
}
