import { BgmEditor, BGM_YOUTUBE_NOTE } from "@/app/components/bgm-editor";
import type { BgmTrack } from "@/lib/bgm-shared";

/**
 * 사이트 전체 BGM. 공용 설정이라 회원 누구나 넣고 지울 수 있다.
 * 로그·캐릭터에 BGM 이 있으면 그 화면에서는 이 목록 대신 그쪽을 튼다.
 */
export function BgmSettings({ tracks }: { tracks: BgmTrack[] }) {
  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">BGM</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        화면 오른쪽 위 플레이어에서 아래 순서대로 재생됩니다. 저절로 시작하지 않고, 보는 사람이 재생 버튼을 눌러야 나옵니다.
        로그·캐릭터에 따로 BGM 을 넣으면 그 로그 방·프로필 화면에서는 이 목록 대신 그쪽을 틀고, 나오면 다시 이 목록으로
        돌아옵니다. {BGM_YOUTUBE_NOTE}
      </p>
      <BgmEditor scope={{ kind: "site" }} tracks={tracks} emptyText="아직 없습니다. 곡을 넣으면 플레이어가 나타납니다." />
    </section>
  );
}
