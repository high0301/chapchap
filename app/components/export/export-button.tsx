"use client";

import { useState, type ReactNode } from "react";
import { ExportDialog } from "./export-dialog";

/** 누르면 PDF 내보내기 창을 연다. logIds 가 null 이면 전체 로그 중에서 고르는 창. */
export function ExportButton({ logIds, className, children }: { logIds: number[] | null; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <ExportDialog logIds={logIds} onClose={() => setOpen(false)} />}
    </>
  );
}
