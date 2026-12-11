import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getLog, listAllCharacters, listLogCategories, listLogRefs } from "@/lib/data";
import { parseIdParam } from "@/lib/params";
import { getSecretInfo, secretPostsEnabled } from "@/lib/secret";
import { updateLog } from "../../actions";
import { LogForm } from "../../log-form";
import { DeleteLogButton } from "./delete-button";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { ActiveSpace } from "@/app/(main)/nav-links";
import { SecretEnabledProvider } from "@/app/components/secret";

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
  const [characters, logs, categories, secret] = await Promise.all([
    listAllCharacters(),
    listLogRefs(log.spaceId),
    listLogCategories(log.spaceId),
    getSecretInfo("log", id),
  ]);

  return (
    <ResetOnNavigate>
      <ActiveSpace id={log.spaceId} />
      <SecretEnabledProvider value={await secretPostsEnabled()}>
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
        />
      </SecretEnabledProvider>
      {log.createdBy === user.id && (
        <section className="mt-20 max-w-xl border-t border-line-soft pt-6">
          <DeleteLogButton logId={log.id} />
        </section>
      )}
    </ResetOnNavigate>
  );
}
