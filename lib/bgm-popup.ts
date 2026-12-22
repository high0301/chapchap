import type { BgmTrack } from "@/lib/bgm-shared";

/**
 * BGM 팝업 창. 유튜브 영상이 사이트 화면을 가리지 않도록 BGM 을 따로 띄운 창에서 튼다.
 * 사이트 창과 팝업 창은 BroadcastChannel 로 주고받는다: 무엇을 틀지(전체 / 로그 방 / 프로필 BGM)는 사이트 창이 정하고,
 * 팝업은 받은 목록을 튼다. 팝업이 열려 있는 동안 사이트 창은 플레이어 대신 "팝업에서 재생 중" 막대만 띄운다.
 */
export const BGM_POPUP_PATH = "/bgm-popup";
export const BGM_POPUP_NAME = "hte-bgm";
export const BGM_POPUP_FEATURES = "popup,width=480,height=560";
export const BGM_CHANNEL = "hte:bgm-popup";

/** 이어 틀 곡과 자리 */
export type BgmHandoff = { id: number; time: number; play: boolean };

/** 틀 목록. source 는 목록 이름 (전체 BGM 이면 "site"), label 은 화면에 보이는 이름 */
export type BgmList = { tracks: BgmTrack[]; source: string; label: string };

export type BgmMessage =
  /** 사이트 창 → 팝업: 열려 있나? (사이트 창을 새로 열 때) */
  | { t: "ping" }
  /** 팝업 → 사이트 창: 열려 있다 */
  | { t: "open" }
  /** 팝업 → 사이트 창: 막 열렸다. 연 창은 목록과 이어 틀 자리를 보낸다 */
  | { t: "ready" }
  /** 사이트 창 → 팝업: 틀 목록 */
  | ({ t: "list"; start?: BgmHandoff | null } & BgmList)
  /** 사이트 창 → 팝업: 닫아라 */
  | { t: "close" }
  /** 팝업 → 사이트 창: 닫혔다. 그때 틀던 곡과 자리 */
  | { t: "closed"; state: BgmHandoff | null };
