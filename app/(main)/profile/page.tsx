import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { listCharacterBgm } from "@/lib/bgm";
import { getProfilePair, listProfiles } from "@/lib/data";
import type { CharacterProfile } from "@/lib/types";
import { ResetOnNavigate } from "@/app/components/reset-on-navigate";
import { EmptyState } from "@/app/components/empty-state";
import { ReadOnlyProvider } from "@/app/components/read-only";
import { resolveViewerSpace } from "@/lib/spaces";
import { ProfileStage } from "./profile-stage";

export default function ProfilePage({ searchParams }: PageProps<"/profile">) {
  return (
    // 좌/우 두 칸을 한 화면에 고정한다 (모바일도 나란히)
    <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <h1 className="sr-only">Profile</h1>
      <Suspense fallback={null}>
        <Stage searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Pair = [number | null, number | null];

function defaultPair(profiles: CharacterProfile[], meId: number): Pair {
  // 왼쪽은 내 캐릭터(없으면 아무나), 오른쪽은 왼쪽과 다른 캐릭터 — 가능하면 다른 사람 것
  const left = profiles.find((p) => p.ownerId === meId) ?? profiles[0];
  const right =
    profiles.find((p) => p.id !== left?.id && p.ownerId !== left?.ownerId) ?? profiles.find((p) => p.id !== left?.id);
  return [left?.id ?? null, right?.id ?? null];
}

async function Stage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer("profile");
  const sp = await searchParams;
  const space = await resolveViewerSpace(viewer, "profile", sp.s);
  if (!space) return <EmptyState>프로필 게시판이 없습니다. Settings 의 메뉴에서 만들 수 있습니다.</EmptyState>;
  const [profiles, saved] = await Promise.all([listProfiles(), getProfilePair(space.id)]);
  // 캐릭터 BGM (좌우 두 캐릭터의 곡을 이어서 튼다)
  const bgm = await listCharacterBgm(profiles.map((p) => p.id));
  const known = (id: number | null) => (id !== null && profiles.some((p) => p.id === id) ? id : null);
  const fromParam = (v: unknown) => known(typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);

  // 처음 보여 줄 조합: 주소에 지정된 것(등록·수정 후 돌아올 때) > 누군가 마지막으로 고른 것 > 기본값
  const savedPair: Pair | null = saved && [known(saved[0]), known(saved[1])];
  const initial: Pair =
    sp.l !== undefined || sp.r !== undefined
      ? [fromParam(sp.l), fromParam(sp.r)]
      : (savedPair ?? defaultPair(profiles, viewer.actorId));

  // 등록/수정 후 ?l=&r= 로 돌아오면 보관돼 있던 옛 선택 대신 이 값으로 다시 시작해야 한다.
  return (
    <ResetOnNavigate>
      <ReadOnlyProvider value={viewer.readOnly}>
        <ProfileStage key={space.id} spaceId={space.id} profiles={profiles} meId={viewer.actorId} initial={initial} saved={savedPair} bgm={bgm} />
      </ReadOnlyProvider>
    </ResetOnNavigate>
  );
}
