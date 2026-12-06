"use client";

import { useState, type ReactNode } from "react";
import type { ExportKind } from "@/lib/export/shared";
import { ExportDialog } from "./export-dialog";

/** 누르면 PDF 내보내기 창을 연다. ids 가 null 이면 전체 중에서 고르는 창. kind 는 기본이 LOG 의 로그. */
export function ExportButton({
  kind = "log",
  ids,
  className,
  title,
  children,
}: {
  kind?: ExportKind;
  ids: number[] | null;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} title={title} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <ExportDialog kind={kind} ids={ids} onClose={() => setOpen(false)} />}
    </>
  );
}
