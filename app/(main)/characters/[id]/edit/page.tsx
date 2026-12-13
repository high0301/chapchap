import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMyCharacter, listCharacterImages } from "@/lib/data";
import { listBgm } from "@/lib/bgm";
import { parseIdParam } from "@/lib/params";
import { CharacterEditor } from "../../character-form";
import { CharacterImages } from "../../character-images";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { BgmSection } from "@/app/components/bgm-section";

export default function EditCharacterPage({ params, searchParams }: PageProps<"/characters/[id]/edit">) {
  return (
    <PageShell title="Edit Character">
      <Suspense fallback={null}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Editor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const id = parseIdParam((await params).id);
  // 남의 캐릭터나 삭제된 캐릭터는 404
  const character = await getMyCharacter(id, user.id);
  if (!character) notFound();

  const [sp, images, bgm] = await Promise.all([searchParams, listCharacterImages([id]), listBgm({ kind: "character", id })]);
  const slot = sp.slot === "l" || sp.slot === "r" ? sp.slot : undefined;
  const keep = typeof sp.keep === "string" && /^\d{1,9}$/.test(sp.keep) ? sp.keep : undefined;
  const space = typeof sp.space === "string" && /^\d{1,9}$/.test(sp.space) ? sp.space : undefined;
  const back = space ? `s=${space}` : "";
  const cancelHref = slot
    ? `/profile?${slot}=${id}${keep ? `&${slot === "l" ? "r" : "l"}=${keep}` : ""}${back ? `&${back}` : ""}`
    : "/characters";
  return (
    <ResetOnNavigate>
      <CharacterEditor character={character} slot={slot} keep={keep} space={space} cancelHref={cancelHref} />
      <CharacterImages characterId={id} images={images.get(id) ?? []} />
      <BgmSection scope={{ kind: "character", id }} tracks={bgm} />
    </ResetOnNavigate>
  );
}
