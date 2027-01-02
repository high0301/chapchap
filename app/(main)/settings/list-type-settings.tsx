"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/app/components/field";
import { cx } from "@/lib/cx";
import { LIST_TYPES, type ListType } from "@/lib/list-type";
import { menuTarget, type MenuTarget } from "@/lib/site-settings-shared";
import { saveListType } from "./space-actions";

type Item = { id: number; kind: MenuTarget; name: string; hidden: boolean; listType: ListType };

/** 게시판별 목록 타입 (공용, 배포용: 같은 종류라도 게시판마다 따로). 누르면 바로 저장된다. */
export function ListTypeSettings({ spaces }: { spaces: Item[] }) {
  // 저장 중에만 고른 값을 먼저 보인다. 끝나면 새로 받은 spaces 의 값을 쓴다 (Menu 에서 게시판을 더하거나 지워도 맞는다)
  const [choosing, setChoosing] = useState<{ id: number; type: ListType } | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const choose = (id: number, type: ListType) => {
    setChoosing({ id, type });
    setError(undefined);
    start(async () => {
      const r = await saveListType(id, type).catch(() => ({ error: "저장하지 못했습니다." }));
      if (r.error) setError(r.error);
      start(() => setChoosing(null));
    });
  };

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">List Type</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        게시판마다 목록 모양을 고릅니다. 섬네일 가로타입은 섬네일 옆에, 세로타입은 섬네일 아래에 글 정보가 나옵니다. 섬네일 타입으로 두면 글을 쓰거나 고칠 때 섬네일 이미지를 꼭 올려야 하고, 목록에 섬네일과
        제목, 작성일, 작성자, 댓글·메모 수가 보입니다. 그 전에 쓴 글은 섬네일 자리가 비어 보입니다.
      </p>
      {spaces.length === 0 ? (
        <p className="mt-6 text-xs text-muted">목록 모양을 고를 수 있는 게시판이 없습니다.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-2">
          {spaces.map((s) => {
            const current = choosing?.id === s.id ? choosing.type : s.listType;
            return (
              <li key={s.id} className="box-soft flex flex-wrap items-center gap-x-4 gap-y-2 bg-paper px-4 py-2.5">
                <p className="min-w-0 flex-1 basis-40 truncate text-sm">
                  {s.name}
                  <span className="ml-2 text-[11px] text-muted">
                    {menuTarget(s.kind).name.split(" ")[0]}
                    {s.hidden && " · 숨김"}
                  </span>
                </p>
                <div role="group" aria-label={`${s.name} 목록 타입`} className="seg flex shrink-0 text-xs">
                  {LIST_TYPES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      disabled={pending}
                      aria-pressed={current === t.value}
                      onClick={() => current !== t.value && choose(s.id, t.value)}
                      className={cx("px-2.5 py-2 transition-colors sm:px-4", current === t.value ? "bg-ink text-paper" : "text-muted hover:text-ink")}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <FormError className="mt-2">{error}</FormError>
    </section>
  );
}
