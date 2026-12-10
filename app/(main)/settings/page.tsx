import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { cx } from "@/lib/cx";
import { listCustomEmojis } from "@/lib/emojis";
import { PageShell } from "@/app/components/page-shell";
import { CustomEmojis } from "./custom-emojis";
import { signupCode, signupCodeFromEnv } from "@/lib/site-secrets";
import { InviteCode } from "./invite-code";
import { getSiteSettings, menuIconVersions, pageBgVersions } from "@/lib/site-settings";
import { pageBgKey } from "@/lib/home-design";
import { getVisitorSettings } from "@/lib/visitor";
import { sql } from "@/lib/db";
import { getSendKeys } from "@/lib/send-key-server";
import { PublicSiteSettings } from "./public-site-settings";
import { RecoverySettings } from "./recovery-settings";
import { SecretSettings } from "./secret-settings";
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
      <nav aria-label="설정 종류" className="seg mb-10 flex w-fit text-xs">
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
      {tab === "common" ? <CommonSettings /> : <PersonalSettings />}
    </>
  );
}

async function CommonSettings() {
  const user = await requireUser();
  const [emojis, code, site, spaces, counts, visitor, icons, pageBgs] = await Promise.all([
    listCustomEmojis(),
    signupCode(),
    getSiteSettings(),
    listSpaces(),
    spaceItemCounts(),
    getVisitorSettings(),
    menuIconVersions(),
    pageBgVersions(),
  ]);
  return (
    <>
      <SiteSettingsForm initial={site} />
      <OgImageSettings version={site.ogImageVersion} />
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
      <LogoSettings version={site.logoVersion} tint={site.logoTint} />
      <MenuSettings spaces={spaces.map((sp) => ({ ...sp, count: counts.get(sp.id) ?? 0 }))} icons={Object.fromEntries(icons)} />
      <InviteCode code={code} fromEnv={signupCodeFromEnv()} />
      <PublicSiteSettings initial={site.publicSite} />
      <VisitorSettingsForm
        initial={visitor}
        spaces={spaces.map((sp) => ({ id: sp.id, kind: sp.kind, name: spaceName(sp), hidden: sp.hidden }))}
      />
      <SecretSettings initial={site.secretPosts} />
      <CustomEmojis emojis={emojis} meId={user.id} />
      <Suspense fallback={null}>
        <VersionInfo />
      </Suspense>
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
      <SendKeySettings initial={sendKeys} />
      <RecoverySettings hasCode={rows.some((r) => r.id === user.id && r.has_code)} others={others} />
    </>
  );
}
