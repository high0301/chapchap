"use client";

import { useEffect, useState } from "react";
import { Button } from "@/app/components/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EXPORT_KINDS, EXPORT_MAX, type ExportKind, type ExportOptions, type ExportPreview } from "@/lib/export/shared";
import { downloadExportPdf, fetchExportPreviews } from "./download";

type Props = {
  /** LOG 의 로그인지, 아카이브 글인지 */
  kind: ExportKind;
  /** 내보낼 글. null 이면 전체를 띄워 그중에서 고르게 한다. */
  ids: number[] | null;
  onClose: () => void;
};

/**
 * PDF 내보내기 창. 내보낼 글의 날짜·제목과 앞부분 미리보기를 보여 주고, 확인하면 PDF 를 내려받는다.
 * 열 때 마운트하고 닫을 때 언마운트하는 식으로 쓴다. (열 때마다 미리보기를 새로 받는다)
 * 배포용: shadcn/ui Dialog 를 쓴다.
 */
export function ExportDialog({ kind, ids: initialIds, onClose }: Props) {
  // 부모가 다시 그려지며 새 배열을 넘겨도 미리보기를 다시 받지 않도록 연 시점의 값으로 고정한다.
  const [logIds] = useState(initialIds);
  const selectable = logIds === null || logIds.length > 1;
  const text = EXPORT_KINDS[kind];

  const [logs, setLogs] = useState<ExportPreview[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(selectable ? [] : logIds));
  // 함께 담을 것: 모두 켠 채로 시작한다
  const [options, setOptions] = useState<ExportOptions>(() => Object.fromEntries(text.options.map((o) => [o.key, true])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchExportPreviews(kind, logIds).then(
      (data) => !cancelled && setLogs(data),
      (e: Error) => !cancelled && setLoadError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [kind, logIds]);

  const close = () => {
    if (!busy) onClose();
  };

  const toggle = (id: number) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const allSelected = !!logs?.length && logs.every((l) => selected.has(l.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(logs?.map((l) => l.id)));

  // 화면에 실제로 보이는 로그만 내보낸다. (그 사이 지워진 로그는 빠진다)
  const ids = logs?.filter((l) => selected.has(l.id)).map((l) => l.id) ?? [];
  const tooMany = ids.length > EXPORT_MAX;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await downloadExportPdf(kind, ids, options);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(720px,calc(100dvh-32px))] w-[min(560px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pb-4 text-left">
          <DialogTitle>PDF로 내보내기</DialogTitle>
          <DialogDescription className="text-xs">
            {selectable ? text.pick : text.one}
          </DialogDescription>
        </DialogHeader>

        {selectable && logs && logs.length > 0 && (
          <label className="mx-4 flex shrink-0 cursor-pointer items-center gap-3 rounded-lg bg-wash px-2 py-2.5 text-xs">
            <input type="checkbox" checked={allSelected} onChange={toggleAll} className="size-4 accent-ink" />
            전체 선택
            <span className="ml-auto text-muted tabular-nums">
              {ids.length} / {logs.length}
            </span>
          </label>
        )}

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-6">
          {loadError ? (
            <p className="py-10 text-center text-sm text-danger">{loadError}</p>
          ) : !logs ? (
            <p className="py-10 text-center text-sm text-muted">불러오는 중…</p>
          ) : logs.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">내보낼 {text.noun}이 없습니다.</p>
          ) : (
            <ul>
              {logs.map((log) => (
                <li key={log.id} className="-mx-3 rounded-lg px-3 transition-colors hover:bg-wash">
                  <PreviewRow log={log} checked={selectable ? selected.has(log.id) : undefined} onToggle={() => toggle(log.id)} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rule-t shrink-0 py-1.5 [--rule-inset:1.5rem]">
          {text.options.map((o) => (
            <label key={o.key} className="flex cursor-pointer items-center gap-3 px-6 py-1.5 text-xs">
              <input
                type="checkbox"
                checked={!!options[o.key]}
                onChange={(e) => setOptions((cur) => ({ ...cur, [o.key]: e.target.checked }))}
                className="size-4 shrink-0 accent-ink"
              />
              <span className="shrink-0">{o.label}</span>
              <span className="min-w-0 text-muted">{o.hint}</span>
            </label>
          ))}
        </div>

        <div className="rule-t flex shrink-0 items-center justify-end gap-2 px-6 py-4 [--rule-inset:1.5rem]">
          {(error || tooMany) && (
            <p className="mr-auto text-xs text-danger" role="alert">
              {error ?? `한 번에 ${EXPORT_MAX}개까지 내보낼 수 있습니다.`}
            </p>
          )}
          <Button variant="subtle" size="md" onClick={close} disabled={busy}>
            취소
          </Button>
          <Button variant="solid" size="md" onClick={confirm} disabled={busy || ids.length === 0 || tooMany}>
            {busy ? "만드는 중…" : "확인"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 글 한 건: 날짜, 제목, 첫 글 몇 줄 미리보기. checked 가 있으면 고를 수 있는 줄이 된다. */
function PreviewRow({ log, checked, onToggle }: { log: ExportPreview; checked?: boolean; onToggle: () => void }) {
  const content = (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline gap-3">
        <time className="text-[12px] tracking-wider text-muted tabular-nums">{log.date}</time>
        <span className="ml-auto shrink-0 text-[11px] text-muted tabular-nums">{log.meta}</span>
      </div>
      <p className="mt-0.5 truncate text-[14px] font-medium">{log.title ?? <span className="text-muted">무제</span>}</p>
      <div className="mt-2 flex flex-col gap-0.5 text-[12px] leading-relaxed text-ink-soft">
        {log.lines.length === 0 ? (
          <p className="text-muted">아직 글이 없습니다.</p>
        ) : (
          log.lines.map((line, i) => (
            <p key={i} className={`line-clamp-1 ${line.speaker ? "" : "font-semibold"}`}>
              {line.speaker && <span className="mr-1.5 font-semibold text-ink">{line.speaker}</span>}
              {line.text}
            </p>
          ))
        )}
      </div>
    </div>
  );

  if (checked === undefined) return <div className="py-4">{content}</div>;
  return (
    <label className="flex cursor-pointer gap-3 py-4">
      <input type="checkbox" checked={checked} onChange={onToggle} className="mt-0.5 size-4 shrink-0 accent-ink" />
      {content}
    </label>
  );
}
