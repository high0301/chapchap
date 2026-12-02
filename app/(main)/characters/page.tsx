import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { listMyCharacters } from "@/lib/data";
import { ButtonLink } from "@/app/components/button";
import { EmptyState } from "@/app/components/empty-state";
import { PageShell } from "@/app/components/page-shell";
import { CharacterRow } from "./character-form";

export default function CharactersPage() {
  return (
    <PageShell
      title="Characters"
      description="내 계정의 캐릭터입니다. 로그를 만들 때 고른 캐릭터로만 그 로그에서 대사를 쓸 수 있습니다."
      actions={
        <ButtonLink href="/characters/new" size="md">
          + NEW
        </ButtonLink>
      }
    >
      <Suspense fallback={null}>
        <List />
      </Suspense>
    </PageShell>
  );
}

async function List() {
  const user = await requireUser();
  const characters = await listMyCharacters(user.id);
  return (
    <ul className="flex max-w-2xl flex-col gap-0.5">
      {characters.map((c) => (
        <CharacterRow key={c.id} character={c} />
      ))}
      {characters.length === 0 && (
        <li>
          <EmptyState compact>아직 캐릭터가 없습니다.</EmptyState>
        </li>
      )}
    </ul>
  );
}
