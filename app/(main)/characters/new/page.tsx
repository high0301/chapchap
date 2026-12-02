import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { CharacterEditor } from "../character-form";
import { PageShell } from "@/app/components/page-shell";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";

export default function NewCharacterPage({ searchParams }: PageProps<"/characters/new">) {
  return (
    <PageShell title="New Character">
      <Suspense fallback={null}>
        <Editor searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Editor({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const sp = await searchParams;
  // 프로필 화면의 등록 버튼에서 왔으면 저장 후 그 슬롯으로 돌아간다.
  const slot = sp.slot === "l" || sp.slot === "r" ? sp.slot : undefined;
  const keep = typeof sp.keep === "string" && /^\d{1,9}$/.test(sp.keep) ? sp.keep : undefined;
  const space = typeof sp.space === "string" && /^\d{1,9}$/.test(sp.space) ? sp.space : undefined;
  const back = space ? `s=${space}` : "";
  const cancelHref = slot
    ? `/profile?${[keep ? `${slot === "l" ? "r" : "l"}=${keep}` : "", back].filter(Boolean).join("&")}`
    : "/characters";
  return (
    <ResetOnNavigate>
      <CharacterEditor slot={slot} keep={keep} space={space} cancelHref={cancelHref} />
      <p className="mt-12 max-w-4xl border-t border-line-soft pt-6 text-xs text-muted">
        상태별 스탠딩·프로필 이미지(표정)는 캐릭터를 등록한 뒤 수정 화면에서 여러 장 추가할 수 있습니다.
      </p>
    </ResetOnNavigate>
  );
}
