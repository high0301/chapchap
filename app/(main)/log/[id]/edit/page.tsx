import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getLog, listAllCharacters, listLogCategories, listLogRefs } from "@/lib/data";
import { listBgm } from "@/lib/bgm";
import { getScriptInfo } from "@/lib/scripts";
import { parseIdParam } from "@/lib/params";
import { getSecretInfo, secretPostsEnabled } from "@/lib/secret";
import { updateLog } from "../../actions";
import { LogForm } from "../../log-form";
import { DeleteLogButton } from "./delete-button";
import { thumbFieldOf } from "@/lib/thumbs";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { ActiveSpace } from "@/app/(main)/nav-links";
import { SecretEnabledProvider } from "@/app/components/secret";
import { BgmSection } from "@/app/components/bgm-section";
import { SectionAnchor, StickySectionBar } from "@/app/components/section-nav";
import { logFormSections } from "../../form-sections";

export default function EditLogPage({ params }: PageProps<"/log/[id]/edit">) {
  return (
    <PageShell title="Edit Log">
      <Suspense fallback={null}>
        <Form params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Form({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = parseIdParam((await params).id);
  const log = await getLog(id);
  if (!log) notFound();
  const [characters, logs, categories, secret, thumb] = await Promise.all([
    listAllCharacters(),
    listLogRefs(log.spaceId),
    listLogCategories(log.spaceId),
    getSecretInfo("log", id),
    thumbFieldOf("log", { postId: id }),
  ]);
  // 로그 BGM 은 만든 사람만 고친다
  const mine = log.createdBy === user.id;
  const bgm = mine ? await listBgm({ kind: "log", id: log.id }) : [];
  // 스크립트도 만든 사람만 올리고 다룬다
  const script = mine ? await getScriptInfo(user.id, log.id) : null;
  const secretEnabled = await secretPostsEnabled();

  return (
    <ResetOnNavigate>
      <ActiveSpace id={log.spaceId} />
      {/* 폼이 길어서 칸 이동 탭을 스크롤 영역 위에 붙여 둔다 */}
      <StickySectionBar sections={logFormSections({ script: mine, secret: secretEnabled, bgm: mine, thumb: !!thumb })} />
      <SecretEnabledProvider value={secretEnabled}>
        <LogForm
          action={updateLog.bind(null, log.id)}
          characters={characters}
          logs={logs.filter((l) => l.id !== log.id)}
          categories={categories}
          myUserId={user.id}
          initial={{
            logDate: log.logDate,
            title: log.title,
            characterIds: log.characters.map((c) => c.id),
            sides: Object.fromEntries(log.characters.map((c) => [c.id, c.side])),
            bubbleSides: Object.fromEntries(log.characters.map((c) => [c.id, c.bubbleSide])),
            category: log.category?.name ?? null,
            prevLogId: log.prev?.id ?? null,
            secret: log.secret,
            hasPassword: secret?.hasPassword,
            mode: log.mode,
          }}
          submitLabel="저장"
          cancelHref={`/log/${log.id}`}
          thumb={thumb}
          script={mine ? { logId: log.id, info: script } : undefined}
        />
      </SecretEnabledProvider>
      {mine && (
        <SectionAnchor id="log-bgm">
          <BgmSection scope={{ kind: "log", id: log.id }} tracks={bgm} />
        </SectionAnchor>
      )}
      {mine && (
        <section className="mt-20 max-w-xl border-t border-line-soft pt-6">
          <DeleteLogButton logId={log.id} />
        </section>
      )}
    </ResetOnNavigate>
  );
}
