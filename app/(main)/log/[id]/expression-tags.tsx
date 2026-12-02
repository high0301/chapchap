"use client";

import type { CharacterImage, CharacterImageKind } from "@/lib/types";

export type Look = Partial<Record<CharacterImageKind, number>>;

const KIND_LABEL: Record<CharacterImageKind, string> = { standing: "스탠딩", profile: "프로필" };

/**
 * 작성 칸 위의 표정 태그. 캐릭터에 등록한 키워드가 뱃지로 나오고,
 * 스탠딩/프로필 각각 하나씩 고를 수 있다. 다시 누르면 기본 이미지로 돌아간다.
 */
export function ExpressionTags({
  images,
  value,
  onChange,
  disabled,
}: {
  images: CharacterImage[];
  value: Look;
  onChange: (look: Look) => void;
  disabled?: boolean;
}) {
  if (images.length === 0) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {(["standing", "profile"] as const).map((kind) => {
        const list = images.filter((i) => i.kind === kind);
        if (list.length === 0) return null;
        return (
          <div key={kind} className="flex flex-wrap items-center gap-1" role="group" aria-label={`${KIND_LABEL[kind]} 고르기`}>
            <span className="mr-1 text-[10px] text-muted">{KIND_LABEL[kind]}</span>
            {list.map((img) => {
              const on = value[kind] === img.id;
              return (
                <button
                  key={img.id}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => onChange({ ...value, [kind]: on ? undefined : img.id })}
                  className={`h-6 rounded-full border px-2.5 text-[11px] transition-colors disabled:opacity-40 ${
                    on ? "border-transparent bg-ink text-paper" : "border-transparent bg-wash text-ink-soft hover:bg-line-soft hover:text-ink"
                  }`}
                >
                  {img.keyword}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
