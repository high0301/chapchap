"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { InlineEmoji } from "@/app/components/emoji-text";
import { CustomEmojiImg } from "@/app/components/custom-emoji-img";
import { FieldHint, FieldLabel } from "@/app/components/field";
import { CustomReactionPreview } from "@/app/components/reaction-bar";
import { cx } from "@/lib/cx";
import { IMAGE_DROP_ACCEPT, imageRejectMessage } from "@/lib/image-drop";
import {
  CUSTOM_EMOJI_CATEGORY_MAX,
  CUSTOM_EMOJI_MAX_MB,
  CUSTOM_EMOJI_NAME_CHARS,
  CUSTOM_EMOJI_NAME_RE,
  customEmojiUrl,
  type CustomEmoji,
} from "@/lib/types";
import { addCustomEmoji, deleteCustomEmoji, updateCustomEmoji } from "./actions";

/**
 * 커스텀 이모지 등록·관리. 올린 이모지는 모두의 반응 고르기 창에 나온다.
 * 누구나 올릴 수 있고, 이름·분류를 고치거나 지우는 건 올린 사람만 한다.
 */
export function CustomEmojis({ emojis, meId }: { emojis: CustomEmoji[]; meId: number }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? emojis.filter((e) => e.name.includes(q) || e.category.toLowerCase().includes(q)) : emojis;
  const categories = [...new Set(emojis.map((e) => e.category).filter(Boolean))];
  const existingNames = new Set(emojis.map((e) => e.name));

  const groups = new Map<string, CustomEmoji[]>();
  for (const e of shown) groups.set(e.category, [...(groups.get(e.category) ?? []), e]);

  return (
    <section className="max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Custom Emoji</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        올린 이모지는 메모·댓글의 반응 고르기 창에 나와서 모두가 쓸 수 있습니다. 이름·분류를 고치거나 지우는 건 올린 사람만
        할 수 있고, 지우면 그 이모지로 단 반응도 함께 사라집니다.
      </p>

      <AddEmojiForm categories={categories} existingNames={existingNames} />

      <div className="mt-10 flex items-end justify-between gap-4">
        <FieldLabel>
          등록된 이모지 <span className="tabular-nums">{emojis.length}</span>
        </FieldLabel>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="이름·분류 검색"
          aria-label="이모지 검색"
          className="field w-48"
        />
      </div>

      {shown.length === 0 ? (
        <p className="mt-4 text-xs text-muted">{q ? "찾는 이모지가 없습니다." : "아직 없습니다."}</p>
      ) : (
        [...groups].map(([category, list]) => (
          <div key={category} className="mt-6">
            <p className="text-[11px] text-muted">{category || "분류 없음"}</p>
            <ul className="mt-2 flex flex-col gap-0.5">
              {list.map((e) => (
                <EmojiRow key={e.id} emoji={e} mine={e.createdBy === meId} categories={categories} />
              ))}
            </ul>
          </div>
        ))
      )}
      <datalist id="emoji-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </section>
  );
}

const MAX_BYTES = CUSTOM_EMOJI_MAX_MB * 1024 * 1024;
/** 한 번에 줄 세울 수 있는 최대 개수 */
const QUEUE_MAX = 50;

/** 파일 이름에서 이모지 이름 후보를 만든다. */
const nameFromFile = (file: string) =>
  file
    .normalize("NFC") // macOS 는 한글 파일 이름을 자모로 풀어 둔다
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(new RegExp(`[^${CUSTOM_EMOJI_NAME_CHARS}]+`, "g"), "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);

/** taken 에 없는 이름을 만든다. 겹치면 _2, _3 … 을 붙인다. */
function uniqueName(base: string, taken: Set<string>) {
  const b = base || "emoji";
  if (!taken.has(b)) return b;
  for (let i = 2; ; i++) {
    const tail = `_${i}`;
    const n = b.slice(0, 32 - tail.length) + tail;
    if (!taken.has(n)) return n;
  }
}

type Draft = {
  key: string;
  file: File;
  url: string;
  name: string;
  category: string;
  /** 크게 노출 */
  big: boolean;
  uploading?: boolean;
  /** 서버가 돌려준 오류 */
  error?: string;
};

/**
 * 이모지 올리기. 이미지를 끌어다 놓거나(여러 장·폴더도, 갤러리와 같은 react-dropzone), 골라서, 또는 붙여넣어서 줄을 세우고
 * 이름·분류를 다듬은 뒤 한꺼번에 올린다. 줄마다 반응·텍스트 내에서 작게 보일 모습을 미리 보여 준다.
 */
function AddEmojiForm({ categories, existingNames }: { categories: string[]; existingNames: Set<string> }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [category, setCategory] = useState("");
  const [notice, setNotice] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const draftsRef = useRef(drafts);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  // 떠날 때 미리보기 주소를 놓아 준다.
  useEffect(() => () => draftsRef.current.forEach((d) => URL.revokeObjectURL(d.url)), []);

  /** 형식·용량은 이미 거른 파일을 줄에 넣는다. 거른 사유(rejected)가 있으면 함께 알린다. */
  function addFiles(files: File[], rejected?: string) {
    if (files.length === 0 && !rejected) return;
    const skipped: string[] = [];
    const current = draftsRef.current;
    const taken = new Set([...existingNames, ...current.map((d) => d.name)]);
    const next: Draft[] = [];
    for (const f of files) {
      if (current.length + next.length >= QUEUE_MAX) {
        skipped.push(f.name);
        continue;
      }
      // 클립보드 그림은 이름이 모두 image.png 라 번호가 붙어 겹치지 않는다.
      const name = uniqueName(nameFromFile(f.name), taken);
      taken.add(name);
      next.push({ key: crypto.randomUUID(), file: f, url: URL.createObjectURL(f), name, category, big: false });
    }
    draftsRef.current = [...current, ...next];
    setDrafts(draftsRef.current);
    const notes = [rejected, skipped.length && `한 번에 ${QUEUE_MAX}개까지라 ${skipped.length}개는 뺐습니다.`].filter(Boolean);
    setNotice(notes.length ? notes.join(" ") : undefined);
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: IMAGE_DROP_ACCEPT,
    maxSize: MAX_BYTES,
    multiple: true,
    disabled: uploading,
    onDrop: (accepted, rejected) => addFiles(accepted, rejected.length ? imageRejectMessage(rejected, CUSTOM_EMOJI_MAX_MB) : undefined),
  });

  // 화면 어디서든 이미지를 붙여넣으면 줄에 넣는다. 글자 붙여넣기는 건드리지 않는다.
  // 붙여넣기는 react-dropzone 을 거치지 않으니 형식·용량을 여기서 거른다.
  const addFilesRef = useRef(addFiles);
  useEffect(() => {
    addFilesRef.current = addFiles;
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      e.preventDefault();
      const ok = files.filter((f) => f.type in IMAGE_DROP_ACCEPT && f.size <= MAX_BYTES);
      addFilesRef.current(ok, ok.length < files.length ? `PNG·JPG·WEBP·GIF, ${CUSTOM_EMOJI_MAX_MB}MB 이하만 붙여넣을 수 있습니다.` : undefined);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const patch = (key: string, p: Partial<Draft>) => setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...p } : d)));
  function remove(key: string) {
    setDrafts((list) => {
      const d = list.find((x) => x.key === key);
      if (d) URL.revokeObjectURL(d.url);
      return list.filter((x) => x.key !== key);
    });
  }
  function clearAll() {
    drafts.forEach((d) => URL.revokeObjectURL(d.url));
    setDrafts([]);
    setNotice(undefined);
  }

  /** 올리기 전에 줄마다 찾을 수 있는 문제 */
  function problemOf(d: Draft): string | undefined {
    if (!CUSTOM_EMOJI_NAME_RE.test(d.name)) return "이름은 한글·영문 소문자·숫자·_ 로 32자까지";
    if (existingNames.has(d.name)) return "이미 있는 이름입니다";
    if (drafts.some((x) => x.key !== d.key && x.name === d.name)) return "목록 안에서 이름이 겹칩니다";
    if (d.category.trim().length > CUSTOM_EMOJI_CATEGORY_MAX) return `분류는 ${CUSTOM_EMOJI_CATEGORY_MAX}자까지`;
  }
  const ready = drafts.filter((d) => !problemOf(d));

  async function uploadAll() {
    setUploading(true);
    setNotice(undefined);
    let ok = 0;
    let failed = 0;
    // 한 장씩 차례로 보낸다. 실패한 줄은 남겨서 고쳐 다시 올릴 수 있게 한다.
    for (const d of ready) {
      patch(d.key, { uploading: true, error: undefined });
      const data = new FormData();
      data.set("image", d.file);
      data.set("name", d.name);
      data.set("category", d.category);
      if (d.big) data.set("big", "on");
      let error: string | undefined;
      try {
        error = (await addCustomEmoji(data)).error;
      } catch {
        error = "올리지 못했습니다.";
      }
      if (error) {
        failed++;
        patch(d.key, { uploading: false, error });
      } else {
        ok++;
        remove(d.key);
      }
    }
    setUploading(false);
    setNotice([ok && `${ok}개를 올렸습니다.`, failed && `${failed}개는 올리지 못했습니다.`].filter(Boolean).join(" "));
  }

  // 공통 분류를 바꾸면, 아직 예전 공통 분류를 그대로 쓰는 줄도 함께 바꾼다.
  function changeCategory(next: string) {
    setDrafts((list) => list.map((d) => (d.category === category ? { ...d, category: next } : d)));
    setCategory(next);
  }

  return (
    <div className="mt-8 box-soft p-5">
      <div
        {...getRootProps({
          "aria-label": "이모지 이미지 고르기",
          className: cx(
            "flex cursor-pointer flex-col items-center justify-center gap-1.5 border border-dashed px-4 py-8 text-center transition-colors",
            isDragActive ? "border-ink bg-wash" : "border-line hover:bg-wash/40",
          ),
        })}
      >
        <input {...getInputProps()} />
        <p className="text-sm">{isDragActive ? "여기에 놓으세요" : "이미지를 끌어다 놓거나 눌러서 고르세요"}</p>
        <p className="text-[11px] leading-relaxed text-muted">
          여러 장·폴더를 한꺼번에 · 복사한 그림은 Ctrl+V 로 붙여넣기 · 파일 이름이 이모지 이름이 됩니다
        </p>
        <p className="text-[11px] text-muted">
          PNG·JPG·WEBP·GIF · 한 장 {CUSTOM_EMOJI_MAX_MB}MB · 한 번에 {QUEUE_MAX}개 · 움직이는 GIF 도 됩니다 · 128px 로 줄여 저장
        </p>
      </div>

      {notice && (
        <p role="status" className="mt-3 text-xs text-muted">
          {notice}
        </p>
      )}

      {drafts.length > 0 && (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-6">
            <label className="block w-56">
              <FieldLabel>분류</FieldLabel>
              <input
                value={category}
                onChange={(e) => changeCategory(e.target.value)}
                list="emoji-categories"
                maxLength={CUSTOM_EMOJI_CATEGORY_MAX}
                placeholder={categories[0] ? `예: ${categories[0]}` : "선택 항목"}
                disabled={uploading}
                className="field mt-2"
              />
              <FieldHint>아래 줄 모두에 적용 · 줄마다 따로 바꿀 수도 있습니다</FieldHint>
            </label>
            <div className="ml-auto flex items-center gap-3">
              <span className="text-xs text-muted tabular-nums">
                {ready.length}/{drafts.length} 준비됨
              </span>
              <Button variant="subtle" onClick={clearAll} disabled={uploading}>
                모두 비우기
              </Button>
              <Button variant="solid" onClick={uploadAll} disabled={uploading || ready.length === 0}>
                {uploading ? "올리는 중…" : `${ready.length}개 올리기`}
              </Button>
            </div>
          </div>

          <ul className="mt-4 flex flex-col gap-0.5">
            {drafts.map((d) => {
              const problem = d.error ?? problemOf(d);
              return (
                <li key={d.key} className="flex flex-wrap items-center gap-x-5 gap-y-2 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-wash/60">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.url} alt="" className="size-10 object-contain" />
                  </span>
                  <div className="flex min-w-0 flex-wrap items-start gap-3">
                    <div>
                      <input
                        value={d.name}
                        onChange={(e) => patch(d.key, { name: e.target.value.toLowerCase(), error: undefined })}
                        maxLength={32}
                        aria-label="이름"
                        aria-invalid={!!problem}
                        disabled={d.uploading}
                        className="field w-40"
                      />
                      <p className={cx("mt-1 max-w-40 text-[11px]", problem && !d.uploading ? "text-danger" : "text-muted")}>
                        {d.uploading ? "올리는 중…" : (problem ?? `:${d.name}:`)}
                      </p>
                    </div>
                    <input
                      value={d.category}
                      onChange={(e) => patch(d.key, { category: e.target.value, error: undefined })}
                      list="emoji-categories"
                      maxLength={CUSTOM_EMOJI_CATEGORY_MAX}
                      placeholder="분류"
                      aria-label="분류"
                      disabled={d.uploading}
                      className="field w-28"
                    />
                    <BigCheckbox
                      checked={d.big}
                      onChange={(big) => patch(d.key, { big })}
                      disabled={d.uploading}
                    />
                  </div>
                  <EmojiSizePreview src={d.url} name={d.name} big={d.big} />
                  <Button size="sm" variant="subtle" className="ml-auto" onClick={() => remove(d.key)} disabled={d.uploading}>
                    빼기
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/** '크게 노출' 체크박스. 글 속과 반응에서 64x64 로 크게 보이게 한다(고르기 창에서는 그대로 작다). */
function BigCheckbox({
  checked,
  onChange,
  defaultChecked,
  disabled,
}: {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  defaultChecked?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="flex h-[38px] items-center gap-1.5 text-[12px] whitespace-nowrap" title="글 속과 반응에서 64x64 로 크게 보여요">
      <input
        type="checkbox"
        name="big"
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onChange && ((e) => onChange(e.target.checked))}
        disabled={disabled}
      />
      크게 노출
    </label>
  );
}

/** 작게 쓰일 때의 모습: 반응, 그리고 메모(작은 글)·로그(큰 글) 텍스트 내에 끼었을 때. 크게 노출이면 반응·텍스트 내 모두 64x64 */
function EmojiSizePreview({ src, name, big = false }: { src: string; name: string; big?: boolean }) {
  const token = `:${name}:`;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-hidden>
      <span className="flex items-center gap-1.5">
        <span className="mr-0.5 text-[10px] text-muted">반응</span>
        <CustomReactionPreview src={src} name={name} count={1} big={big} />
      </span>
      <span className="flex items-center gap-3">
        <span className="text-[10px] text-muted">텍스트 내</span>
        <span className="text-[12.5px] leading-[1.7] whitespace-nowrap text-ink">
          좋아요 <InlineEmoji src={src} token={token} big={big} />
        </span>
        {!big && (
          <span className="text-[15.5px] leading-[1.85] whitespace-nowrap text-ink">
            좋아요 <InlineEmoji src={src} token={token} />
          </span>
        )}
      </span>
    </div>
  );
}

function EmojiRow({ emoji, mine, categories }: { emoji: CustomEmoji; mine: boolean; categories: string[] }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function save(form: FormData) {
    start(async () => {
      const r = await updateCustomEmoji(emoji.id, form);
      setError(r.error);
      if (!r.error) setEditing(false);
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-4 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-3">
      <CustomEmojiImg
        src={customEmojiUrl(emoji.id)}
        alt={`:${emoji.name}:`}
        loading="lazy"
        className="shrink-0 object-contain"
        normal="size-8"
        wide="h-8 w-auto max-w-32"
      />

      {editing ? (
        <form
          className="flex min-w-0 flex-1 flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save(new FormData(e.currentTarget));
          }}
        >
          <input
            name="name"
            defaultValue={emoji.name}
            required
            maxLength={32}
            pattern={`[${CUSTOM_EMOJI_NAME_CHARS}]{1,32}`}
            aria-label="이름"
            className="field w-40"
            autoFocus
          />
          <input
            name="category"
            defaultValue={emoji.category}
            list="emoji-categories"
            maxLength={CUSTOM_EMOJI_CATEGORY_MAX}
            placeholder={categories[0] ?? "분류"}
            aria-label="분류"
            className="field w-32"
          />
          <BigCheckbox defaultChecked={emoji.big} />
          <Button type="submit" size="sm" variant="solid" disabled={pending}>
            저장
          </Button>
          <Button size="sm" variant="subtle" onClick={() => (setEditing(false), setError(undefined))}>
            취소
          </Button>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">
              :{emoji.name}:{emoji.big && <span className="ml-1.5 text-[11px] text-muted">크게 노출</span>}
            </p>
            <p className="text-[11px] text-muted">{emoji.createdByName ?? "알 수 없음"}</p>
          </div>
          <div className="hidden md:block">
            <EmojiSizePreview src={customEmojiUrl(emoji.id)} name={emoji.name} big={emoji.big} />
          </div>
        </>
      )}

      {mine && !editing && (
        <div className="flex gap-2">
          <Button size="sm" variant="subtle" onClick={() => setEditing(true)}>
            수정
          </Button>
          <Button size="sm" variant="subtle" onClick={() => setConfirming(true)}>
            삭제
          </Button>
        </div>
      )}
      {error && <p className="w-full text-xs text-danger">{error}</p>}

      <ConfirmDialog
        open={confirming}
        title={`:${emoji.name}: 을 지울까요?`}
        message="이 이모지로 단 반응도 모두 사라집니다."
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await deleteCustomEmoji(emoji.id);
            setConfirming(false);
            setError(r.error);
          })
        }
      />
    </li>
  );
}
