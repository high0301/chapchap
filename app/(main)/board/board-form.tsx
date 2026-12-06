"use client";

import { useActionState, useDeferredValue, useMemo, useState } from "react";
import { Button, ButtonLink } from "@/app/components/button";
import { FieldHint, FieldLabel, FormError } from "@/app/components/field";
import { SecretFields } from "@/app/components/secret";
import { cx } from "@/lib/cx";
import {
  CHAT_FORMATS,
  detectFormat,
  parseChat,
  resolveSpeakers,
  speakersOf,
  type ChatFormat,
  type ChatSide,
  type ChatSpeaker,
} from "@/lib/chat-parse";
import {
  BOARD_LINK_LABEL_MAX,
  BOARD_LINK_URL_MAX,
  BOARD_LINKS_MAX,
  BOARD_RAW_MAX,
  BOARD_SPEAKER_LABEL_MAX,
  BOARD_TITLE_MAX,
  type BoardCategory,
  type BoardLink,
  type BoardTag,
  type GalleryLogRef,
} from "@/lib/types";
import { LogPicker } from "../gallery/log-picker";
import { TagPicker } from "../gallery/tag-picker";
import type { BoardFormState } from "./actions";
import { ChatView } from "./chat-view";

type Initial = {
  title: string;
  format: ChatFormat | null;
  raw: string;
  speakers: ChatSpeaker[];
  category: string | null;
  tags: string[];
  links: BoardLink[];
  /** 이은 로그 id */
  logs: number[];
  secret?: boolean;
  hasPassword?: boolean;
};

export function BoardForm({
  action,
  initial,
  categories,
  tags,
  logOptions,
  submitLabel,
  cancelHref,
}: {
  action: (prev: BoardFormState, form: FormData) => Promise<BoardFormState>;
  initial: Initial;
  categories: BoardCategory[];
  tags: BoardTag[];
  /** 이을 수 있는 로그 (LogPicker) */
  logOptions: GalleryLogRef[];
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [title, setTitle] = useState(initial.title);
  const [choice, setChoice] = useState<ChatFormat | "auto">(initial.format ?? "auto");
  const [raw, setRaw] = useState(initial.raw);
  const [overrides, setOverrides] = useState<ChatSpeaker[]>(initial.speakers);
  const [fileError, setFileError] = useState<string>();
  const [category, setCategory] = useState(initial.category);
  const [tagNames, setTagNames] = useState(initial.tags);
  // 빈 줄 하나는 늘 둔다 (처음 쓰는 사람이 바로 적을 수 있도록)
  const [links, setLinks] = useState<BoardLink[]>(initial.links.length ? initial.links : [{ label: "", url: "" }]);
  const [logIds, setLogIds] = useState(initial.logs);

  // 긴 대화를 붙여 넣어도 입력이 버벅이지 않도록 파싱은 한 박자 늦게 한다.
  const deferredRaw = useDeferredValue(raw);
  const detected = useMemo(() => detectFormat(deferredRaw), [deferredRaw]);
  const format = choice === "auto" ? detected : choice;
  const items = useMemo(() => parseChat(deferredRaw, format), [deferredRaw, format]);
  const speakers = useMemo(() => resolveSpeakers(speakersOf(items), overrides), [items, overrides]);
  const messageCount = items.filter((i) => i.type === "msg").length;

  function editSpeaker(name: string, patch: Partial<Pick<ChatSpeaker, "label" | "side">>) {
    const current = speakers.find((s) => s.name === name);
    if (!current) return;
    setOverrides((list) => [...list.filter((s) => s.name !== name), { ...current, ...patch }]);
  }

  async function loadFile(file: File | undefined) {
    if (!file) return;
    setFileError(undefined);
    if (file.size > BOARD_RAW_MAX * 4) {
      setFileError("파일이 너무 큽니다.");
      return;
    }
    setRaw((await file.text()).replace(/^﻿/, ""));
  }

  return (
    <form action={formAction} className="max-w-6xl">
      <input type="hidden" name="format" value={format} />
      <input type="hidden" name="speakers" value={JSON.stringify(speakers)} />
      {category !== null && <input type="hidden" name="category" value={category} />}
      {tagNames.map((n) => (
        <input key={n} type="hidden" name="tags" value={n} />
      ))}
      <input type="hidden" name="links" value={JSON.stringify(links)} />
      {logIds.map((id) => (
        <input key={id} type="hidden" name="logs" value={id} />
      ))}

      <label className="block max-w-xl">
        <FieldLabel>제목</FieldLabel>
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={BOARD_TITLE_MAX}
          required
          className="field mt-2"
        />
      </label>

      <div className="mt-8 grid max-w-4xl gap-8 md:grid-cols-2">
        <div>
          <FieldLabel>카테고리</FieldLabel>
          <p className="mt-1 text-xs text-muted">하나만 고를 수 있습니다. 새 이름을 쓰고 Enter 를 누르면 만들어집니다.</p>
          {/* 하나만 고른다: 다른 것을 누르거나 새로 만들면 바꾸고, 고른 것을 다시 누르면 뺀다. */}
          <TagPicker
            tags={categories}
            selected={category === null ? [] : [category]}
            onChange={(names) => setCategory(names.at(-1) ?? null)}
            prefix=""
          />
        </div>
        <div>
          <FieldLabel>
            태그 <span className="tabular-nums">{tagNames.length}</span>
          </FieldLabel>
          <p className="mt-1 text-xs text-muted">여러 개를 붙일 수 있습니다.</p>
          <TagPicker tags={tags} selected={tagNames} onChange={setTagNames} />
        </div>
      </div>

      <section className="mt-8 max-w-2xl">
        <FieldLabel>
          링크 <span className="tabular-nums">{links.filter((l) => l.url.trim()).length}</span>
        </FieldLabel>
        <p className="mt-1 text-xs text-muted">원본 트윗·타래 주소 등을 걸어 둡니다. 이름을 비우면 주소가 그대로 보입니다.</p>
        <LinkFields links={links} onChange={setLinks} />
      </section>

      <section className="mt-8 max-w-2xl">
        <FieldLabel>
          로그 <span className="tabular-nums">{logIds.length}</span>
        </FieldLabel>
        <p className="mt-1 text-xs text-muted">이 글과 이어지는 로그를 고르면 로그 화면에서도 이 글로 바로 갈 수 있습니다.</p>
        <LogPicker logs={logOptions} selected={logIds} onChange={setLogIds} />
      </section>

      <fieldset className="mt-8">
        <legend>
          <FieldLabel>형식</FieldLabel>
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          <FormatChip active={choice === "auto"} onClick={() => setChoice("auto")}>
            자동{raw.trim() && ` · ${CHAT_FORMATS.find((f) => f.value === detected)?.label}`}
          </FormatChip>
          {CHAT_FORMATS.map((f) => (
            <FormatChip key={f.value} active={choice === f.value} onClick={() => setChoice(f.value)}>
              {f.label}
            </FormatChip>
          ))}
        </div>
      </fieldset>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between">
            <FieldLabel>대화 붙여 넣기</FieldLabel>
            <label className="cursor-pointer text-[11px] text-muted hover:text-ink">
              txt 파일 불러오기
              <input
                type="file"
                accept=".txt,text/plain"
                className="sr-only"
                onChange={(e) => {
                  void loadFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <textarea
            name="raw"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            maxLength={BOARD_RAW_MAX}
            spellCheck={false}
            placeholder={PLACEHOLDER}
            className="thin-scroll mt-2 h-[28rem] w-full resize-y rounded-md border border-input bg-transparent px-3 py-2.5 font-mono text-[13px] leading-relaxed placeholder:text-muted/70"
          />
          <FieldHint>
            카카오톡: 대화방 ≡ → 대화 내용 내보내기(txt) 또는 PC 에서 메시지를 골라 복사 · 트위터: 타래를 드래그해 복사 · 그 밖에는
            &quot;이름: 내용&quot;
          </FieldHint>
          <FieldHint>
            링크: 대화 속 https://… 주소는 저절로 링크가 됩니다. 글자에 걸려면{" "}
            <code className="font-mono text-ink-soft">[보일 글자](https://주소)</code> 로 적으세요.
          </FieldHint>
          {fileError && <FormError className="mt-1">{fileError}</FormError>}
        </div>

        <div className="flex min-w-0 flex-col">
          <FieldLabel>
            미리보기{messageCount > 0 && <span className="ml-2 normal-case tracking-normal">메시지 {messageCount.toLocaleString()}개</span>}
          </FieldLabel>
          <div className="thin-scroll mt-2 h-[28rem] overflow-y-auto box-soft p-4">
            {messageCount === 0 ? (
              <p className="py-20 text-center text-sm text-muted">
                {raw.trim() ? "읽어 낸 메시지가 없습니다. 형식을 바꿔 보세요." : "붙여 넣으면 여기에 보입니다."}
              </p>
            ) : (
              <ChatView items={items} speakers={speakers} />
            )}
          </div>
        </div>
      </div>

      {speakers.length > 0 && (
        <section className="mt-8 max-w-xl">
          <FieldLabel>화자</FieldLabel>
          <ul className="mt-2">
            {speakers.map((s) => (
              <li key={s.name} className="flex items-center gap-3 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-2">
                <input
                  value={s.label}
                  onChange={(e) => editSpeaker(s.name, { label: e.target.value })}
                  onBlur={(e) => !e.target.value.trim() && editSpeaker(s.name, { label: s.name })}
                  maxLength={BOARD_SPEAKER_LABEL_MAX}
                  aria-label={`${s.name} 표시 이름`}
                  className="min-w-0 flex-1 bg-transparent py-1 text-sm focus:outline-none"
                />
                {s.label !== s.name && <span className="max-w-[30%] truncate text-[11px] text-muted">원문 {s.name}</span>}
                <SideToggle value={s.side} onChange={(side) => editSpeaker(s.name, { side })} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <SecretFields className="mt-8" initialSecret={initial.secret} hasPassword={initial.hasPassword} />

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="solid" disabled={pending || messageCount === 0}>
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

/** 게시물 링크 칸들: 이름 + 주소. 줄을 더하고 뺄 수 있다. */
function LinkFields({ links, onChange }: { links: BoardLink[]; onChange: (links: BoardLink[]) => void }) {
  const edit = (i: number, patch: Partial<BoardLink>) => onChange(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="mt-2">
      <ul>
        {links.map((l, i) => (
          <li key={i} className="flex items-center gap-2 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-1.5">
            <input
              value={l.label}
              onChange={(e) => edit(i, { label: e.target.value })}
              maxLength={BOARD_LINK_LABEL_MAX}
              placeholder="이름 (예: 원본 트윗)"
              aria-label={`링크 ${i + 1} 이름`}
              className="w-36 shrink-0 bg-transparent py-1 text-sm placeholder:text-muted/70 focus:outline-none sm:w-44"
            />
            <input
              // type="url" 은 https:// 없이 붙여 넣은 주소를 막으므로 글자 칸으로 둔다 (저장할 때 붙여 준다)
              inputMode="url"
              autoComplete="url"
              value={l.url}
              onChange={(e) => edit(i, { url: e.target.value })}
              maxLength={BOARD_LINK_URL_MAX}
              placeholder="https://"
              aria-label={`링크 ${i + 1} 주소`}
              className="min-w-0 flex-1 bg-transparent py-1 text-sm placeholder:text-muted/70 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onChange(links.length > 1 ? links.filter((_, j) => j !== i) : [{ label: "", url: "" }])}
              aria-label={`링크 ${i + 1} 빼기`}
              className="shrink-0 px-1 text-lg leading-none text-muted hover:text-ink"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      {links.length < BOARD_LINKS_MAX && (
        <button
          type="button"
          onClick={() => onChange([...links, { label: "", url: "" }])}
          className="mt-2 text-[11px] text-muted hover:text-ink"
        >
          + 링크 더하기
        </button>
      )}
    </div>
  );
}

function FormatChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "hl h-8 px-1 text-xs",
        active ? "font-medium" : "text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function SideToggle({ value, onChange }: { value: ChatSide; onChange: (side: ChatSide) => void }) {
  return (
    <div className="seg flex shrink-0" role="group" aria-label="말풍선 위치">
      {(["left", "right"] as const).map((side) => (
        <button
          key={side}
          type="button"
          aria-pressed={value === side}
          onClick={() => onChange(side)}
          className={cx("h-7 px-2.5 text-[11px] transition-colors", value === side ? "bg-ink text-paper" : "text-muted hover:text-ink")}
        >
          {side === "left" ? "왼쪽" : "오른쪽"}
        </button>
      ))}
    </div>
  );
}

const PLACEHOLDER = `[이름1] [오후 3:24] 내용
[이름2] [오후 3:25] 답 내용

또는

이름
@name
·
11월 20일
트윗 본문`;
