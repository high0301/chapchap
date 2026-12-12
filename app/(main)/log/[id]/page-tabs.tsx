"use client";

import { useRef, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { useReadOnly } from "@/app/components/read-only";
import { LOG_PAGE_NAME_MAX, MAIN_PAGE_NAME, type LogPage } from "@/lib/types";

type Props = {
  logId: number;
  pages: LogPage[];
  /** 이 페인이 보고 있는 페이지 (null = 메인) */
  value: number | null;
  onChange: (pageId: number | null) => void;
  /** 서버가 돌려준 새 페이지 목록 */
  onPagesChanged: (pages: LogPage[]) => void;
  /** 오른쪽 끝 버튼 (나눠 보기 / 닫기) */
  actions?: ReactNode;
};

async function call(
  url: string,
  method: string,
  body?: unknown,
): Promise<{ pages: LogPage[]; page?: LogPage }> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "처리하지 못했습니다.");
  return data;
}

/**
 * 채팅 페이지 탭 줄. 탭을 눌러 이 페인의 페이지를 바꾼다.
 * 회원은 + 로 새 페이지를 만들고, 탭을 두 번 눌러 이름을 바꾼다. 고른 탭의 × 로 지운다(확인 창을 거친다).
 * 메인과 개인 페이지는 바꾸거나 지울 수 없다.
 */
export function PageTabs({
  logId,
  pages,
  value,
  onChange,
  onPagesChanged,
  actions,
}: Props) {
  const readOnly = useReadOnly();
  // adding: 새 페이지 이름 입력 중 · editing: 이름을 바꾸는 페이지 id
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  // 저장 중 표시. Enter 로 저장하면 busy 로 입력칸이 disabled 되며 포커스가 빠져 onBlur 가 한 번 더 저장을 부른다.
  // state(busy)는 그 순간 아직 false 라 막지 못하므로 ref 로 막는다.
  const savingRef = useRef(false);
  const [removing, setRemoving] = useState<LogPage | null>(null);

  const tabs: { id: number | null; name: string; ownerId: number | null }[] = [
    { id: null, name: MAIN_PAGE_NAME, ownerId: null },
    ...pages,
  ];

  async function submitNew() {
    const name = draft.trim();
    if (!name) return setAdding(false);
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    try {
      const data = await call(`/api/logs/${logId}/pages`, "POST", { name });
      onPagesChanged(data.pages);
      if (data.page) onChange(data.page.id);
      setAdding(false);
      setDraft("");
    } catch (e) {
      alert((e as Error).message);
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  async function submitRename(id: number) {
    const name = draft.trim();
    const old = pages.find((p) => p.id === id);
    if (!name || name === old?.name) return setEditing(null);
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    try {
      onPagesChanged(
        (await call(`/api/logs/${logId}/pages/${id}`, "PATCH", { name })).pages,
      );
      setEditing(null);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      const data = await call(
        `/api/logs/${logId}/pages/${removing.id}`,
        "DELETE",
      );
      if (value === removing.id) onChange(null);
      onPagesChanged(data.pages);
      setRemoving(null);
      setEditing(null);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const input = (onSubmit: () => void, onCancel: () => void) => (
    <input
      autoFocus
      value={draft}
      maxLength={LOG_PAGE_NAME_MAX}
      disabled={busy}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Enter") {
          e.preventDefault();
          onSubmit();
        } else if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        }
      }}
      onBlur={onSubmit}
      placeholder="페이지 이름"
      className="h-7 w-28 rounded-full bg-wash px-3 text-[13px] outline-none"
    />
  );

  // 배포용: 선 없이 둥근 알약 탭. 고른 탭은 옅은 바탕으로
  return (
    <div className="flex h-11 shrink-0 items-center gap-1 px-3 md:px-6">
      <div
        role="tablist"
        aria-label="채팅 페이지"
        className="thin-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
      >
        {tabs.map((t) => {
          const selected = (t.id ?? 0) === (value ?? 0);
          if (t.id !== null && editing === t.id) {
            return (
              <span
                key={t.id}
                className="flex shrink-0 items-center gap-1.5 px-1"
              >
                {input(
                  () => void submitRename(t.id!),
                  () => setEditing(null),
                )}
                <button
                  type="button"
                  // 입력칸의 blur(=저장)보다 먼저 눌리도록
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => setRemoving(t as LogPage)}
                  className="text-[11px] text-danger hover:underline"
                >
                  삭제
                </button>
              </span>
            );
          }
          const custom = !readOnly && t.id !== null && t.ownerId === null;
          return (
            <span
              key={t.id ?? 0}
              className={`flex h-7 shrink-0 items-stretch rounded-full transition-colors ${
                selected ? "bg-wash" : "hover:bg-wash/60"
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onChange(t.id)}
                onDoubleClick={() => {
                  // 메인과 개인 페이지(주인 이름을 따름)는 이름을 바꾸지 않는다.
                  if (readOnly || t.id === null || t.ownerId !== null) return;
                  setDraft(t.name);
                  setEditing(t.id);
                }}
                title={
                  !readOnly && t.id !== null && t.ownerId === null
                    ? "두 번 눌러 이름 바꾸기"
                    : undefined
                }
                className={`shrink-0 text-[13px] whitespace-nowrap transition-colors ${
                  selected && custom ? "pr-1 pl-3" : "px-3"
                } ${selected ? "font-medium text-ink" : "text-muted hover:text-ink"}`}
              >
                {t.name}
              </button>
              {/* 직접 만든 페이지는 고른 탭에 × 가 나온다. 실수로 지우지 않게 확인 창을 띄운다. */}
              {selected && custom && (
                <button
                  type="button"
                  onClick={() => setRemoving(t as LogPage)}
                  aria-label={`'${t.name}' 페이지 삭제`}
                  title="페이지 삭제"
                  className="flex w-6 shrink-0 items-center justify-center pr-1.5 text-[13px] leading-none text-muted hover:text-danger"
                >
                  ×
                </button>
              )}
            </span>
          );
        })}
        {!readOnly &&
          (adding ? (
            <span className="flex shrink-0 items-center px-1">
              {input(
                () => void submitNew(),
                () => setAdding(false),
              )}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft("");
                setAdding(true);
              }}
              aria-label="새 페이지"
              title="새 페이지"
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-[15px] text-muted transition-colors hover:bg-wash hover:text-ink"
            >
              +
            </button>
          ))}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2 pl-2">{actions}</div>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={`'${removing?.name ?? ""}' 페이지를 지울까요?`}
        message="이 페이지에 쓴 글도 모두 함께 지워지며, 되돌릴 수 없습니다."
        pending={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
