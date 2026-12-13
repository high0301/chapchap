import { BgmEditor, BGM_YOUTUBE_NOTE } from "./bgm-editor";
import type { BgmScope, BgmTrack } from "@/lib/bgm-shared";

/** 로그·캐릭터 수정 화면의 BGM 칸 (만든 사람에게만 보여 준다) */
export function BgmSection({ scope, tracks }: { scope: Exclude<BgmScope, { kind: "site" }>; tracks: BgmTrack[] }) {
  const where = scope.kind === "log" ? "이 로그 방" : "프로필 화면에서 이 캐릭터를 띄웠을 때";
  return (
    <section className="mt-20 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">BGM</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {where}에서는 사이트 전체 BGM 대신 아래 곡들이 오른쪽 위 플레이어에서 재생되고, 벗어나면 전체 BGM 으로 돌아갑니다.
        {scope.kind === "character" && " 프로필 화면의 두 캐릭터 모두 BGM 이 있으면 왼쪽 캐릭터 곡 다음에 오른쪽 캐릭터 곡이 이어집니다."}{" "}
        {BGM_YOUTUBE_NOTE}
      </p>
      <BgmEditor scope={scope} tracks={tracks} emptyText="아직 없습니다. 비워 두면 사이트 전체 BGM 이 나옵니다." />
    </section>
  );
}
