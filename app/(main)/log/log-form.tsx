"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/app/components/avatar";
import { Button, ButtonLink } from "@/app/components/button";
import { FieldLabel, FormError, TextField } from "@/app/components/field";
import { SecretFields } from "@/app/components/secret";
import { SectionAnchor } from "@/app/components/section-nav";
import { ThumbField } from "@/app/components/thumb-field";
import type { CharacterWithOwner, GalleryLogRef, LogCategory, LogMode, StandingSide } from "@/lib/types";
import { LogPicker } from "../gallery/log-picker";
import { TagPicker } from "../gallery/tag-picker";
import type { ScriptInfo } from "@/lib/scripts";
import type { LogFormState } from "./actions";
import { ScriptField } from "./script-field";
import { BgmDraftField } from "@/app/components/bgm-draft-field";
import { appendBgmDraft, type BgmDraft } from "@/lib/bgm-shared";

type Props = {
  action: (prev: LogFormState, form: FormData) => Promise<LogFormState>;
  characters: CharacterWithOwner[];
  /** 앞 로그로 고를 수 있는 로그 (수정 중인 로그는 뺀 것) */
  logs: GalleryLogRef[];
  categories: LogCategory[];
  myUserId: number;
  initial: {
    logDate: string;
    title: string | null;
    characterIds: number[];
    /** 캐릭터별 스탠딩 위치. 없는 캐릭터는 내 것 오른쪽, 상대 것 왼쪽으로 시작한다. */
    sides?: Record<number, StandingSide | null>;
    /** 배포용: 캐릭터별 말풍선 위치. 없는 캐릭터는 왼쪽으로 시작한다. */
    bubbleSides?: Record<number, StandingSide | null>;
    category?: string | null;
    prevLogId?: number | null;
    secret?: boolean;
    hasPassword?: boolean;
    mode?: LogMode;
  };
  submitLabel: string;
  cancelHref: string;
  /** 스크립트 칸. 로그를 만든 사람에게만 준다 (새 로그는 늘 만든 사람). logId 는 고칠 때만. */
  script?: { logId?: number; info: ScriptInfo | null };
  /** 새 로그를 만들 때 BGM 도 같이 고르게 한다 (고칠 때는 수정 화면 아래의 BGM 칸에서 바로 고친다) */
  bgm?: boolean;
  /** 섬네일 리스트인 게시판이면 섬네일 칸을 둔다 (id 는 이미 올린 섬네일) */
  thumb?: { id: number | null };
};

export function LogForm({ action, characters, logs, categories, myUserId, initial, submitLabel, cancelHref, script, bgm, thumb }: Props) {
  // 만들 때 고른 BGM. 파일이라 폼 칸으로 두지 않고, 보낼 때 폼 데이터에 붙인다.
  const [bgmDrafts, setBgmDrafts] = useState<BgmDraft[]>([]);
  const bgmRef = useRef(bgmDrafts);
  bgmRef.current = bgmDrafts;
  const [state, formAction, pending] = useActionState(async (prev: LogFormState, form: FormData) => {
    if (bgm) {
      const error = appendBgmDraft(form, bgmRef.current);
      if (error) return { error };
    }
    return action(prev, form);
  }, {});
  const [selected, setSelected] = useState(() => new Set(initial.characterIds));
  const [category, setCategory] = useState(initial.category ?? null);
  const [prevLogId, setPrevLogId] = useState(initial.prevLogId ?? null);
  const [sides, setSides] = useState<Record<number, StandingSide>>(() =>
    Object.fromEntries(
      characters.map((c) => [c.id, initial.sides?.[c.id] ?? (c.ownerId === myUserId ? "right" : "left")]),
    ),
  );

  const [bubbleSides, setBubbleSides] = useState<Record<number, StandingSide>>(() =>
    Object.fromEntries(characters.map((c) => [c.id, initial.bubbleSides?.[c.id] ?? "left"])),
  );

  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // 한 캐릭터의 위치를 고르면 다른 사람의 캐릭터는 모두 반대쪽으로 맞춘다.
  const chooseSide = (target: CharacterWithOwner, side: StandingSide) => {
    const other: StandingSide = side === "left" ? "right" : "left";
    setSides((prev) => {
      const next = { ...prev, [target.id]: side };
      for (const c of characters) if (c.ownerId !== target.ownerId) next[c.id] = other;
      return next;
    });
  };

  // 소유자별로 묶어서 보여준다 (내 캐릭터 먼저).
  const groups = new Map<number, { ownerName: string; items: CharacterWithOwner[] }>();
  for (const c of [...characters].sort((a, b) => Number(b.ownerId === myUserId) - Number(a.ownerId === myUserId))) {
    const g = groups.get(c.ownerId) ?? { ownerName: c.ownerName, items: [] };
    g.items.push(c);
    groups.set(c.ownerId, g);
  }

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-10">
      {/* 칸마다 id 를 둔다: 화면 위의 칸 이동 탭(form-sections.ts)이 찾아간다 */}
      <div id="log-basic" className="grid scroll-mt-16 gap-8 sm:grid-cols-[180px_1fr]">
        <TextField label="Date" className="tabular-nums" type="date" name="logDate" defaultValue={initial.logDate} required />
        <TextField label="Title (선택)" name="title" maxLength={100} defaultValue={initial.title ?? ""} placeholder="제목 없음" />
      </div>

      {thumb && (
        <SectionAnchor id="log-thumb">
          <ThumbField current={thumb.id} />
        </SectionAnchor>
      )}

      <SectionAnchor id="log-layout">
        <ModePicker initial={initial.mode ?? "unified"} />
      </SectionAnchor>

      <fieldset id="log-characters" className="scroll-mt-16">
        <legend className="mb-1">
          <FieldLabel>Characters</FieldLabel>
        </legend>
        <p className="mb-4 text-xs text-muted">이 로그에서 대사를 쓸 캐릭터를 고르세요. 각자 자기 캐릭터로만 쓸 수 있습니다. 고른 캐릭터 옆 L / R 은 스탠딩이 뜨는 위치이고, 아래에서 말풍선 위치를 따로 고를 수 있습니다.</p>
        {characters.length === 0 ? (
          <p className="rounded-lg bg-wash/70 px-4 py-6 text-center text-sm text-muted">
            등록된 캐릭터가 없습니다.{" "}
            <Link href="/characters" className="text-ink underline underline-offset-4">
              캐릭터 등록
            </Link>
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {[...groups].map(([ownerId, g]) => (
              <div key={ownerId}>
                <p className="mb-2 text-xs text-ink-soft">{ownerId === myUserId ? `${g.ownerName} (나)` : g.ownerName}</p>
                <div className="flex flex-wrap gap-2">
                  {g.items.map((c) => {
                    const on = selected.has(c.id);
                    return (
                      <div key={c.id} className="flex items-stretch overflow-hidden rounded-full bg-wash">
                        <label className="flex cursor-pointer items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-sm transition-colors hover:bg-line-soft has-checked:bg-ink has-checked:text-paper">
                          <input
                            type="checkbox"
                            name="characters"
                            value={c.id}
                            checked={on}
                            onChange={(e) => toggle(c.id, e.target.checked)}
                            className="sr-only"
                          />
                          <Avatar character={c} size={24} />
                          {c.name}
                        </label>
                        {on && (
                          <SidePicker name={c.name} value={sides[c.id]} onChange={(side) => chooseSide(c, side)} />
                        )}
                        {on && <input type="hidden" name={`side_${c.id}`} value={sides[c.id]} />}
                        {on && <input type="hidden" name={`bubble_${c.id}`} value={bubbleSides[c.id]} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {selected.size > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-xs text-ink-soft">말풍선 위치</p>
            <div className="flex flex-wrap gap-2">
              {characters
                .filter((c) => selected.has(c.id))
                .map((c) => (
                  <div key={c.id} className="flex items-center gap-2 rounded-full bg-wash pl-1.5 text-sm">
                    <Avatar character={c} size={24} />
                    {c.name}
                    <SidePicker
                      name={c.name}
                      label="말풍선 위치"
                      value={bubbleSides[c.id]}
                      // 말풍선은 다른 캐릭터와 같은 쪽에 둘 수도 있어서, 고른 캐릭터만 바꾼다.
                      onChange={(side) => setBubbleSides((prev) => ({ ...prev, [c.id]: side }))}
                    />
                  </div>
                ))}
            </div>
          </div>
        )}
      </fieldset>

      <div id="log-category" className="scroll-mt-16">
        <FieldLabel>Category</FieldLabel>
        <p className="mt-1 text-xs text-muted">하나만 고를 수 있습니다. 새 이름을 쓰고 Enter 를 누르면 카테고리가 만들어집니다.</p>
        {category !== null && <input type="hidden" name="category" value={category} />}
        {/* 하나만 고른다: 다른 것을 누르거나 새로 만들면 바꾸고, 고른 것을 다시 누르면 뺀다. */}
        <TagPicker
          tags={categories}
          selected={category === null ? [] : [category]}
          onChange={(names) => setCategory(names.at(-1) ?? null)}
          prefix=""
        />
      </div>

      <div id="log-previous" className="scroll-mt-16">
        <FieldLabel>Previous Log</FieldLabel>
        <p className="mt-1 text-xs text-muted">이 로그 바로 앞에 오는 로그를 고르면 둘이 순서대로 이어집니다. 한 로그 뒤에는 하나만 이어집니다.</p>
        {prevLogId !== null && <input type="hidden" name="prevLogId" value={prevLogId} />}
        {/* 하나만 고른다: 다른 로그를 누르면 바꾸고, 고른 로그를 다시 누르면 뺀다. */}
        <LogPicker
          logs={logs}
          selected={prevLogId === null ? [] : [prevLogId]}
          onChange={(ids) => setPrevLogId(ids.at(-1) ?? null)}
        />
      </div>

      {script && (
        <SectionAnchor id="log-script">
          <ScriptField logId={script.logId} initial={script.info} />
        </SectionAnchor>
      )}

      {/* 비밀글을 꺼 두면 SecretFields 가 아무것도 그리지 않는다 (탭에서도 뺀다) */}
      <SectionAnchor id="log-secret" className="empty:hidden">
        <SecretFields initialSecret={initial.secret} hasPassword={initial.hasPassword} />
      </SectionAnchor>

      {bgm && (
        <SectionAnchor id="log-bgm">
          <BgmDraftField drafts={bgmDrafts} onChange={setBgmDrafts} />
        </SectionAnchor>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" variant="solid" disabled={pending}>
          {pending ? "저장 중…" : submitLabel}
        </Button>
        <ButtonLink href={cancelHref} variant="subtle">
          취소
        </ButtonLink>
        <FormError>{state.error}</FormError>
      </div>
    </form>
  );
}

const MODES: { value: LogMode; label: string; hint: string }[] = [
  { value: "unified", label: "기본", hint: "모두 한 화면에서 대화합니다. 탭으로 페이지를 나누고 두 개까지 나란히 볼 수 있습니다." },
  {
    value: "personal",
    label: "통합 · 개인",
    hint: "참가자마다 개인 대화창이 좌우로 나뉘고(주인만 씀), 함께 나누는 대화는 '통합' 탭을 누르면 가운데 창으로 뜹니다.",
  },
];

/** 로그 화면 방식: 기본 / 통합·개인 */
function ModePicker({ initial }: { initial: LogMode }) {
  return (
    <fieldset>
      <legend className="mb-3">
        <FieldLabel>Layout</FieldLabel>
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {MODES.map((m) => (
          <label
            key={m.value}
            className="flex cursor-pointer flex-col gap-1 rounded-lg bg-wash/70 px-4 py-3 transition-colors hover:bg-wash has-checked:bg-wash has-checked:ring-2 has-checked:ring-ink/60"
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <input type="radio" name="mode" value={m.value} defaultChecked={initial === m.value} className="accent-ink" />
              {m.label}
            </span>
            <span className="text-xs leading-relaxed text-muted">{m.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** 스탠딩(또는 말풍선) 위치 L / R. 캐릭터 칩 오른쪽에 붙는다. */
function SidePicker({
  name,
  label = "스탠딩 위치",
  value,
  onChange,
}: {
  name: string;
  label?: string;
  value: StandingSide;
  onChange: (side: StandingSide) => void;
}) {
  return (
    <div role="radiogroup" aria-label={`${name} ${label}`} className="flex pr-1">
      {(["left", "right"] as const).map((side) => (
        <button
          key={side}
          type="button"
          role="radio"
          aria-checked={value === side}
          aria-label={side === "left" ? "왼쪽" : "오른쪽"}
          onClick={() => onChange(side)}
          className={`my-1 w-7 rounded-full text-[11px] font-semibold transition-colors ${
            value === side ? "bg-ink text-paper" : "text-muted hover:bg-line-soft hover:text-ink"
          }`}
        >
          {side === "left" ? "L" : "R"}
        </button>
      ))}
    </div>
  );
}
