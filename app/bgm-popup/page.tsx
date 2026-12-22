import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { BgmPopup } from "./bgm-popup";

export const metadata: Metadata = { title: "BGM" };

/** BGM 팝업 창 (사이트 창의 BGM 플레이어에서 연다). 틀 목록은 사이트 창이 보내 준다. lib/bgm-popup.ts */
export default function BgmPopupPage() {
  return (
    <>
      <BgmPopup />
      {/* 사이트 공통 메타데이터(app/layout.tsx)가 요청 시점에 DB 를 읽으므로 이 화면도 요청 시점에 그린다 */}
      <Suspense fallback={null}>
        <RequestTime />
      </Suspense>
    </>
  );
}

async function RequestTime() {
  await connection();
  return null;
}
