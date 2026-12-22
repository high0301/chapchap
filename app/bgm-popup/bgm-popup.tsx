"use client";

import { useEffect, useRef, useState } from "react";
import { BgmDeck } from "@/app/(main)/bgm-player";
import { BGM_CHANNEL, type BgmHandoff, type BgmList, type BgmMessage } from "@/lib/bgm-popup";

export function BgmPopup() {
  const [list, setList] = useState<(BgmList & { start?: BgmHandoff | null }) | null>(null);
  const report = useRef<(() => BgmHandoff | null) | null>(null);

  useEffect(() => {
    const ch = new BroadcastChannel(BGM_CHANNEL);
    const post = (m: BgmMessage) => ch.postMessage(m);
    ch.onmessage = (e: MessageEvent<BgmMessage>) => {
      const m = e.data;
      if (m.t === "list") setList(m);
      else if (m.t === "ping") post({ t: "open" });
      else if (m.t === "close") window.close();
    };
    // 닫힐 때 틀던 자리를 넘겨, 사이트 창이 그 자리부터 이어 틀 수 있게 한다
    const onHide = () => post({ t: "closed", state: report.current?.() ?? null });
    window.addEventListener("pagehide", onHide);
    post({ t: "ready" });
    return () => {
      window.removeEventListener("pagehide", onHide);
      ch.close();
    };
  }, []);

  if (!list) {
    return <p className="p-6 text-sm text-muted">사이트 창에서 BGM 목록을 받는 중입니다…</p>;
  }
  return (
    <BgmDeck mode="popup" tracks={list.tracks} source={list.source} label={list.label} from={list.start} report={report} />
  );
}
