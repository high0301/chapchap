"use client";

import { useEffect } from "react";
import { clearPageBgm, setPageBgm } from "@/lib/bgm-page";
import type { BgmTrack } from "@/lib/bgm-shared";

/**
 * 이 화면의 BGM 을 플레이어에 올린다 (화면에는 아무것도 그리지 않는다).
 * 곡이 없으면 올리지 않아서 사이트 전체 BGM 이 그대로 나온다.
 */
export function PageBgm({ id, label, tracks }: { id: string; label: string; tracks: BgmTrack[] }) {
  useEffect(() => {
    if (tracks.length === 0) return;
    setPageBgm({ key: id, label, tracks });
    return () => clearPageBgm(id);
  }, [id, label, tracks]);
  return null;
}
