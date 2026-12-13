"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldLabel } from "@/app/components/field";
import { formatDateTime } from "@/lib/time";
import { callOf, parseScript, ScriptError, SCRIPT_TEMPLATE } from "@/lib/script-format";
import type { ScriptInfo } from "@/lib/scripts";

type Props = {
  /** 고치는 로그 (새 로그면 없음). 있으면 지금 스크립트의 받기·진행 초기화·지우기를 바로 할 수 있다. */
  logId?: number;
  initial: ScriptInfo | null;
};

/**
 * 로그 작성·수정 폼의 스크립트 칸 (로그를 만든 사람에게만 보인다).
 * 고른 JSON 파일은 폼과 함께 "script" 로 보내져 저장할 때 올라간다 (app/(main)/log/actions.ts).
 * 고르는 즉시 여기서 먼저 검사해 틀린 곳을 알려 주고, 서버도 다시 검사한다.
 */
export function ScriptField({ logId, initial }: Props) {
  const [info, setInfo] = useState(initial);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"reset" | "delete" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // 폼이 저장 뒤 초기화되면(React 가 액션 뒤 폼을 되돌린다) 고른 파일 표시도 비운다
  useEffect(() => {
    const form = fileRef.current?.form;
    if (!form) return;
    const onReset = () => setPicked(null);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  function clearPick() {
    if (fileRef.current) fileRef.current.value = "";
    setPicked(null);
  }

  async function pick(file: File | undefined) {
    setError(null);
    if (!file) return setPicked(null);
    try {
      parseScript(await file.text());
      setPicked(file.name);
    } catch (e) {
      setError(e instanceof ScriptError ? e.message : "파일을 읽지 못했습니다.");
      clearPick();
    }
  }

  async function call(method: string, body?: unknown) {
    if (!logId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/logs/${logId}/script`, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as { script?: ScriptInfo | null; error?: string };
      if (!res.ok) setError(data.error ?? "처리하지 못했습니다.");
      else setInfo(data.script ?? null);
    } catch {
      setError("서버에 닿지 못했습니다.");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  function download(name: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <FieldLabel>Script</FieldLabel>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        JSON 파일을 올리면 채팅에 [@키워드] 처럼 대괄호까지 포함한 키워드를 문장 속에 포함해서 올릴 때 정해진 문장이 나옵니다. 사용법
        핸드아웃이 자동으로 공개되고, JSON 파일 내에서 지정한 핸드아웃은 모두에게 숨겨 두었다가 특정 조건을 채우면 공개됩니다.
      </p>

      {info && (
        <div className="mt-3 border border-line-soft px-4 py-3">
          <ScriptSummary info={info} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="subtle" size="sm" onClick={() => download(`${info.name}.json`, info.source)}>
              받기
            </Button>
            <Button variant="subtle" size="sm" disabled={busy} onClick={() => setConfirm("reset")}>
              진행 초기화
            </Button>
            <Button variant="subtle" size="sm" disabled={busy} onClick={() => setConfirm("delete")} className="hover:text-danger">
              지우기
            </Button>
          </div>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        name="script"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
          {info ? "다른 파일로 바꾸기" : "JSON 파일 고르기"}
        </Button>
        <Button variant="subtle" size="sm" onClick={() => download("script-template.json", JSON.stringify(SCRIPT_TEMPLATE, null, 2))}>
          양식 받기
        </Button>
      </div>
      {picked && (
        <p className="mt-2 flex items-center gap-2 text-xs">
          <span className="min-w-0 truncate">{picked}</span>
          <span className="shrink-0 text-muted">· 저장하면 올라갑니다{info ? " (진행이 처음으로 돌아갑니다)" : ""}</span>
          <button type="button" onClick={clearPick} className="shrink-0 text-muted hover:text-ink">
            취소
          </button>
        </p>
      )}
      {error && <p className="mt-2 text-xs leading-relaxed whitespace-pre-wrap text-danger">{error}</p>}

      <ConfirmDialog
        open={confirm === "reset"}
        title="진행을 처음으로 되돌릴까요?"
        message="차례로 나오는 문장이 처음부터 다시 나오고, 공개된 숨은 핸드아웃은 다시 숨겨집니다. 이미 나온 채팅 글은 그대로입니다."
        confirmLabel="초기화"
        pendingLabel="초기화 중…"
        confirmVariant="solid"
        pending={busy}
        onConfirm={() => void call("POST", { action: "reset" })}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title="스크립트를 지울까요?"
        message="사용법 핸드아웃과 아직 공개되지 않은 숨은 핸드아웃도 함께 지워집니다. 이미 나온 채팅 글과 공개된 핸드아웃은 남습니다."
        pending={busy}
        onConfirm={() => void call("DELETE")}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

function ScriptSummary({ info }: { info: ScriptInfo }) {
  return (
    <div>
      <p className="text-[14px] font-medium">{info.name}</p>
      <p className="text-[11px] text-muted tabular-nums">{formatDateTime(info.updatedAt)} 올림</p>
      <ul className="thin-scroll mt-3 max-h-48 overflow-y-auto border-t border-line-soft text-[12.5px]">
        {info.entries.map((e, i) => (
          <li key={i} className="flex items-baseline gap-2 border-b border-line-soft py-1.5">
            <span className="min-w-0 flex-1 truncate">
              {e.keys.map(callOf).join(" / ")}
              {e.secret && <span className="ml-1 text-[10px] text-muted">숨김</span>}
            </span>
            <span className="shrink-0 text-[11px] text-muted tabular-nums">
              {e.mode === "random" ? `무작위 · ${e.calls}회` : `${Math.min(e.calls, e.lines)}/${e.lines}`}
              {e.together && ` · 함께${e.waiting ? ` (${e.waiting}명 답함)` : ""}`}
            </span>
          </li>
        ))}
      </ul>
      {info.fallback > 0 && <p className="mt-2 text-[11px] text-muted">기본 대답 {info.fallback}줄</p>}
      {info.handouts.length > 0 && (
        <div className="mt-3">
          <p className="label-caps text-[10px] text-muted">숨은 핸드아웃</p>
          <ul className="mt-1 text-[12.5px]">
            {info.handouts.map((h) => (
              <li key={h.key} className="flex items-baseline gap-2 py-0.5">
                <span className="min-w-0 flex-1 truncate">{h.title}</span>
                <span className={`shrink-0 text-[11px] ${h.revealed ? "text-ink" : "text-muted"}`}>{h.revealed ? "공개됨" : "숨김"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
