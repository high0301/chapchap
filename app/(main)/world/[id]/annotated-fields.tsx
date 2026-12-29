"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useReadOnly } from "@/app/components/read-only";
import { cx } from "@/lib/cx";
import { WORLD_FIELD_TYPES, type WorldField, type WorldMemo } from "@/lib/types";
import { EyeGlyph, MemoGlyph, MemoPopover, Pin } from "../../documents/[id]/pdf-annotations";
import {
  addWorldMemo,
  addWorldMemoComment,
  deleteWorldMemo,
  deleteWorldMemoComment,
  updateWorldMemo,
  type WorldMemoResult,
} from "../actions";
import { FIELD_GRID, FieldView, fieldCell } from "../field-view";

type Draft = { fieldId: string; x: number; y: number };

const noopSubscribe = () => () => {};

/**
 * 필드 위에 메모 핀을 붙인다. "메모 달기" 를 켜고 필드의 아무 자리나 누르면 그 자리에 핀이 꽂힌다.
 * 핀 자리는 필드 상자 안의 비율이라, 화면 폭이 바뀌어 배치가 달라져도 같은 필드 위에 남는다.
 */
export function AnnotatedFields({
  postId,
  fields,
  initialMemos,
  meId,
}: {
  postId: number;
  fields: WorldField[];
  initialMemos: WorldMemo[];
  meId: number;
}) {
  const [memos, setMemos] = useState(initialMemos);
  const [placing, setPlacing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [busy, startBusy] = useTransition();
  // 방문자(읽기 전용)는 메모를 볼 수만 있다. 메모 달기 버튼을 숨긴다.
  const readOnly = useReadOnly();
  // 말풍선은 document.body 에 붙이므로 브라우저에 올라온 뒤에만 그린다.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const target = draft ? ("draft" as const) : active;
  const activeMemo = memos.find((m) => m.id === active) ?? null;
  const numberOf = (id: number) => memos.findIndex((m) => m.id === id) + 1;

  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPlacing(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [placing]);

  function run(call: () => Promise<WorldMemoResult>) {
    return new Promise<WorldMemoResult | null>((resolve) => {
      startBusy(async () => {
        const r = await call().catch(() => ({ error: "실패했습니다." }) as WorldMemoResult);
        if (r.error) {
          alert(r.error);
          resolve(null);
          return;
        }
        if (r.memos) setMemos(r.memos);
        resolve(r);
      });
    });
  }

  function describe(fieldId: string) {
    const f = fields.find((x) => x.id === fieldId);
    if (!f) return "";
    return f.title || WORLD_FIELD_TYPES.find((t) => t.type === f.type)!.label;
  }

  return (
    <section className="py-6">
      {/* 내려가도 위에 붙어 있는 도구 줄 (자리 계산은 documents 의 pdf-pages Toolbar 와 같다). BGM 플레이어가 가리는 폭만큼 비켜 선다 */}
      <div className="sticky -top-8 z-10 -mt-2 mb-4 flex flex-wrap items-center gap-1 bg-paper py-2 pr-[max(0px,calc(var(--bgm-reserve,0px)-1.25rem))] text-[11px] text-muted md:-top-14">
        {!readOnly && (
          <ToolButton
            on={placing}
            onClick={() => {
              setPlacing((v) => !v);
              setHidden(false);
            }}
            label={placing ? "자리를 누르세요 · Esc 로 끄기" : "메모 달기"}
          >
            <MemoGlyph />
          </ToolButton>
        )}
        <ToolButton on={hidden} onClick={() => setHidden((v) => !v)} label={hidden ? "메모 보이기" : "메모 가리기"}>
          <EyeGlyph off={hidden} />
        </ToolButton>
        {memos.length > 0 && <span className="ml-2 tabular-nums">메모 {memos.length}</span>}
      </div>

      <ul
        className={cx(FIELD_GRID, placing && !hidden && "cursor-crosshair [&_a]:pointer-events-none")}
        onClick={(e) => {
          if (!placing || hidden) return;
          const box = (e.target as HTMLElement).closest<HTMLElement>("[data-world-field]");
          if (!box) return;
          e.preventDefault();
          const r = box.getBoundingClientRect();
          setActive(null);
          setDraft({
            fieldId: box.dataset.worldField!,
            x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
            y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
          });
          setPlacing(false);
        }}
      >
        {fields.map((f) => {
          const here = hidden ? [] : memos.filter((m) => m.fieldId === f.id);
          const draftHere = !hidden && draft?.fieldId === f.id;
          return (
            <li key={f.id} data-world-field={f.id} className={cx(fieldCell(f), "relative")}>
              <FieldView field={f} />
              {(here.length > 0 || draftHere) && (
                <div className="pointer-events-none absolute inset-0 z-[4]">
                  {here.map((m) => (
                    <Pin
                      key={m.id}
                      target={m.id}
                      x={m.x}
                      y={m.y}
                      label={String(numberOf(m.id))}
                      active={active === m.id}
                      onOpen={() => {
                        setDraft(null);
                        setActive(active === m.id ? null : m.id);
                      }}
                      onDrop={m.authorId === meId ? (x, y) => void run(() => updateWorldMemo(postId, m.id, { x, y })) : undefined}
                    />
                  ))}
                  {draftHere && <Pin target="draft" x={draft.x} y={draft.y} label="+" active onDrop={(x, y) => setDraft({ ...draft, x, y })} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {mounted && target !== null && (
        <MemoPopover
          key={target === "draft" ? "draft" : target}
          target={target}
          memo={activeMemo}
          number={activeMemo ? numberOf(activeMemo.id) : null}
          location={describe(draft?.fieldId ?? activeMemo?.fieldId ?? "")}
          meId={meId}
          busy={busy}
          onClose={() => {
            setDraft(null);
            setActive(null);
          }}
          onSave={async (body) => {
            if (target === "draft") {
              const r = await run(() => addWorldMemo(postId, { ...draft!, body }));
              if (!r) return false;
              setDraft(null);
              setActive(r.id ?? null);
              return true;
            }
            return !!(await run(() => updateWorldMemo(postId, target, { body })));
          }}
          onDelete={async () => {
            if (target === "draft") return false;
            const ok = !!(await run(() => deleteWorldMemo(postId, target)));
            if (ok) setActive(null);
            return ok;
          }}
          onComment={async (body) => target !== "draft" && !!(await run(() => addWorldMemoComment(postId, target, body)))}
          onDeleteComment={async (id) => target !== "draft" && !!(await run(() => deleteWorldMemoComment(postId, target, id)))}
        />
      )}
    </section>
  );
}

function ToolButton({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        "hl flex h-8 items-center gap-1.5 px-1",
        on ? "font-medium" : "text-muted hover:text-ink",
      )}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
