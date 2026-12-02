"use client";

import { useEffect, useRef, useState, useTransition, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent } from "react";
import Link from "next/link";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FormError } from "@/app/components/field";
import { useReadOnly } from "@/app/components/read-only";

type Category = { id: number; name: string };
type Result = { error?: string };

/** 카테고리를 더하고 고치고 지우는 서버 액션. 게시판마다 자기 것을 넘긴다. 이름 바꾸기만 쓰는 곳(태그)은 add·remove 를 뺀다. */
export type CategoryActions = {
  add?: (name: string) => Promise<Result>;
  rename: (id: number, name: string) => Promise<Result>;
  remove?: (id: number) => Promise<Result>;
};

type Setup = {
  actions: CategoryActions;
  maxLength: number;
  /** 지울 때 확인 창에 보이는 설명 */
  deleteMessage?: string;
  /** 화면에 보이는 이름 (기본 "카테고리") */
  label?: string;
};

/** 편집 레이어 너비(px). 버튼 오른쪽으로 이만큼 자리가 없으면 버튼 오른쪽 끝에 맞춰 왼쪽으로 펼친다. */
const POPOVER_WIDTH = 320;

/**
 * 목록 위 카테고리 줄: 전체 | A | B  +. + 를 누르면 그 자리에 카테고리를 더하고 고치는 레이어가 뜬다.
 * 카테고리를 누르면 basePath?category=id 로 간다. (로그·아카이브 공용)
 * param 으로 주소 이름을 바꾸고, query 로 다른 조건(예: "view=board")을 함께 붙일 수 있다.
 */
export function CategoryBar({
  categories,
  currentId,
  basePath,
  param = "category",
  query = "",
  ...setup
}: Setup & { categories: Category[]; currentId: number | null; basePath: string; param?: string; query?: string }) {
  const label = setup.label ?? "카테고리";
  const href = (id: number | null) => {
    const q = [query, id === null ? "" : `${param}=${id}`].filter(Boolean).join("&");
    return q ? `${basePath}?${q}` : basePath;
  };

  return (
    <div className="mb-8">
      <nav aria-label={label} className="flex flex-wrap items-center gap-y-2 text-[13px]">
        <ul className="flex flex-wrap items-center gap-y-2 divide-x divide-line-soft">
          <Item href={href(null)} on={currentId === null}>
            전체
          </Item>
          {categories.map((c) => (
            <Item key={c.id} href={href(c.id)} on={currentId === c.id}>
              {c.name}
            </Item>
          ))}
        </ul>
        {/* 방문자는 카테고리를 고르기만 한다 */}
        <EditButton categories={categories} {...setup} />
      </nav>
    </div>
  );
}

/**
 * + 버튼과 그 자리에 뜨는 편집 레이어. 목록 줄 옆에 붙인다 (카테고리 줄, 태그 줄 공용).
 * 방문자에게는 보이지 않는다.
 */
export function EditButton({ categories, ...setup }: Setup & { categories: Category[] }) {
  const label = setup.label ?? "카테고리";
  const readOnly = useReadOnly();
  const [editing, setEditing] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  function toggle(e: MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setAlignRight(r.left + POPOVER_WIDTH > window.innerWidth - 16);
    setEditing((v) => !v);
  }

  // 레이어 바깥을 누르거나 Esc 를 누르면 닫는다. 삭제 확인 창이 떠 있을 때의 Esc 는 그 창만 닫는다.
  useEffect(() => {
    if (!editing) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setEditing(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setEditing(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [editing]);

  if (readOnly) return null;
  return (
    <div ref={wrapRef} className="relative ml-1">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={editing}
        aria-haspopup="dialog"
        aria-label={`${label} 편집`}
        title={`${label} 편집`}
        className={`flex size-7 items-center justify-center transition-colors hover:text-ink ${editing ? "text-ink" : "text-muted"}`}
      >
        <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4">
          {/* 더할 수 없는(이름만 고치는) 곳은 연필 모양 */}
          <path d={setup.actions.add ? "M5 1v8M1 5h8" : "M6.5 1.5l2 2L3.5 8.5h-2v-2z"} />
        </svg>
      </button>
      {editing && (
        <div
          role="dialog"
          aria-label={`${label} 편집`}
          style={{ width: POPOVER_WIDTH }}
          className={`absolute top-full z-30 mt-1 max-w-[calc(100vw-2rem)] box-pop bg-paper p-4 ${
            alignRight ? "right-0" : "left-0"
          }`}
        >
          <Editor categories={categories} {...setup} />
        </div>
      )}
    </div>
  );
}

function Item({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <li className="px-3 leading-none first:pl-0">
      <Link
        href={href}
        aria-current={on ? "page" : undefined}
        className={`transition-colors ${on ? "font-medium text-ink" : "text-muted hover:text-ink"}`}
      >
        {children}
      </Link>
    </li>
  );
}

/** 한글 조합 중 Enter 는 글자 확정용이라 건너뛴다. */
function onEnter(run: () => void) {
  return (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    run();
  };
}

function Editor({ categories, ...setup }: Setup & { categories: Category[] }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function add() {
    const addName = setup.actions.add;
    if (!addName || !name.trim()) return;
    start(async () => {
      const r = await addName(name);
      setError(r.error);
      if (!r.error) setName("");
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {categories.map((c) => (
        // 이름이 바뀌어 다시 그려지면 입력칸도 새 이름으로 시작한다.
        <Row key={`${c.id}:${c.name}`} category={c} onError={setError} {...setup} />
      ))}
      {setup.actions.add && (
      <div className="flex items-end gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={onEnter(add)}
          maxLength={setup.maxLength}
          placeholder={`새 ${setup.label ?? "카테고리"}`}
          autoFocus
          aria-label={`새 ${setup.label ?? "카테고리"} 이름`}
          className="field"
        />
        <Button size="sm" variant="solid" onClick={add} disabled={pending || !name.trim()} className="shrink-0 whitespace-nowrap">
          추가
        </Button>
      </div>
      )}
      <FormError>{error}</FormError>
    </div>
  );
}

function Row({
  category,
  onError,
  actions,
  maxLength,
  deleteMessage,
  label = "카테고리",
}: Setup & { category: Category; onError: (e: string | undefined) => void }) {
  const [name, setName] = useState(category.name);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const dirty = name.trim() !== category.name;

  function save() {
    if (!dirty || !name.trim()) return;
    start(async () => onError((await actions.rename(category.id, name)).error));
  }

  return (
    <div className="flex items-end gap-2">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onEnter(save)}
        maxLength={maxLength}
        aria-label={`${category.name} 이름`}
        className="field"
      />
      <Button size="sm" variant="subtle" onClick={save} disabled={pending || !dirty || !name.trim()} className="shrink-0 whitespace-nowrap">
        저장
      </Button>
      {actions.remove && (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        disabled={pending}
        className="shrink-0 pb-1 text-[12px] text-muted hover:text-danger"
      >
        삭제
      </button>
      )}
      <ConfirmDialog
        open={confirming}
        title={`「${category.name}」 ${label}를 삭제할까요?`}
        message={deleteMessage}
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            if (!actions.remove) return;
            const r = await actions.remove(category.id);
            setConfirming(false);
            onError(r.error);
          })
        }
      />
    </div>
  );
}
