"use client";

import { useActionState, useState, useTransition } from "react";
import { AutoTextarea } from "@/app/components/auto-textarea";
import { Spinner } from "@/app/components/spinner";
import { Button, ButtonLink } from "@/app/components/button";
import { FieldLabel, FormError } from "@/app/components/field";
import { SecretFields } from "@/app/components/secret";
import { ThumbField } from "@/app/components/thumb-field";
import { cx } from "@/lib/cx";
import {
  GALLERY_MAX_MB,
  WORLD_FIELD_TITLE_MAX,
  WORLD_FIELD_TYPES,
  WORLD_FIELDS_MAX,
  WORLD_IMAGES_PER_FIELD,
  WORLD_LONGTEXT_MAX,
  WORLD_TEMPLATE_NAME_MAX,
  WORLD_TEXT_MAX,
  WORLD_IMPORTANCE_MAX,
  WORLD_IMPORTANCE_MIN,
  WORLD_LINK_LABEL_MAX,
  WORLD_LINKS_MAX,
  WORLD_TITLE_MAX,
  WORLD_URL_MAX,
  worldImageUrl,
  type WorldCategory,
  type WorldLinkRef,
  type WorldPostRef,
  type WorldRealm,
  type WorldField,
  type WorldFieldShape,
  type WorldFieldType,
  type WorldSpan,
  type WorldTag,
  type WorldTemplate,
} from "@/lib/types";
import { TagPicker } from "../gallery/tag-picker";
import { deleteWorldTemplate, saveWorldTemplate, uploadWorldImage, type WorldFormState } from "./actions";
import { FIELD_GRID, fieldCell } from "./field-view";

type Initial = {
  title: string;
  category: string | null;
  realm: string | null;
  importance: number;
  tags: string[];
  fields: WorldField[];
  links: WorldLinkRef[];
  secret?: boolean;
  hasPassword?: boolean;
};

const newId = () => Math.random().toString(36).slice(2, 10);
const typeLabel = (t: WorldFieldType) => WORLD_FIELD_TYPES.find((x) => x.type === t)!.label;

/** 처음 넣을 때의 너비 */
const DEFAULT_SPAN: Record<WorldFieldType, WorldSpan> = { heading: 4, text: 2, longtext: 4, image: 2, link: 2, list: 2 };

/** 구성(종류·제목·너비·높이)으로 빈 필드를 만든다 */
function blank(shape: WorldFieldShape): WorldField {
  const base = { id: newId(), title: shape.title, span: shape.span, rows: shape.rows };
  switch (shape.type) {
    case "heading":
      return { ...base, type: "heading" };
    case "text":
    case "longtext":
      return { ...base, type: shape.type, text: "" };
    case "list":
      return { ...base, type: "list", items: [] };
    case "link":
      return { ...base, type: "link", url: "", label: "" };
    case "image":
      return { ...base, type: "image", images: [] };
  }
}

const shapeOf = (f: WorldField): WorldFieldShape => ({ type: f.type, title: f.title, span: f.span, rows: f.rows });

export function WorldForm({
  action,
  spaceId,
  initial,
  categories,
  tags,
  templates: initialTemplates,
  realms,
  posts,
  submitLabel,
  cancelHref,
  thumb,
}: {
  action: (prev: WorldFormState, form: FormData) => Promise<WorldFormState>;
  /** 이 글의 월드 게시판 (템플릿은 게시판마다 따로) */
  spaceId: number;
  initial: Initial;
  categories: WorldCategory[];
  tags: WorldTag[];
  templates: WorldTemplate[];
  realms: WorldRealm[];
  /** 연결할 수 있는 글 후보 (이 글은 빼고) */
  posts: WorldPostRef[];
  submitLabel: string;
  cancelHref: string;
  /** 섬네일 리스트인 게시판이면 섬네일 칸을 둔다 (id 는 이미 올린 섬네일) */
  thumb?: { id: number | null };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [title, setTitle] = useState(initial.title);
  const [category, setCategory] = useState(initial.category);
  const [tagNames, setTagNames] = useState(initial.tags);
  const [realm, setRealm] = useState(initial.realm);
  const [importance, setImportance] = useState(initial.importance);
  const [links, setLinks] = useState(initial.links);
  // 고른 분류의 id. 아직 저장 전인 새 분류면 undefined (연결할 글이 없다)
  const realmIdNow = realm === null ? null : realms.find((r) => r.name === realm)?.id;
  const [fields, setFields] = useState(initial.fields);
  // 필드마다 올리는 중인 이미지 수
  const [uploading, setUploading] = useState<Record<string, number>>({});
  const busyUploading = Object.values(uploading).some((n) => n > 0);

  const patch = (id: string, p: Partial<WorldField>) =>
    setFields((list) => list.map((f) => (f.id === id ? ({ ...f, ...p } as WorldField) : f)));
  const move = (id: string, by: -1 | 1) =>
    setFields((list) => {
      const i = list.findIndex((f) => f.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const remove = (id: string) => setFields((list) => list.filter((f) => f.id !== id));
  const add = (type: WorldFieldType) =>
    setFields((list) => [...list, blank({ type, title: "", span: DEFAULT_SPAN[type], rows: 1 })]);

  /** 고른 파일을 한 장씩 올리고, 올라간 이미지를 그 필드에 붙인다. */
  async function upload(fieldId: string, files: File[]) {
    for (const file of files) {
      if (file.size > GALLERY_MAX_MB * 1024 * 1024) {
        alert(`${file.name}: 이미지는 ${GALLERY_MAX_MB}MB 이하만 올릴 수 있습니다.`);
        continue;
      }
      setUploading((u) => ({ ...u, [fieldId]: (u[fieldId] ?? 0) + 1 }));
      const fd = new FormData();
      fd.set("image", file);
      const r = await uploadWorldImage(fd).catch(() => ({ error: "올리지 못했습니다.", id: undefined }));
      setUploading((u) => ({ ...u, [fieldId]: (u[fieldId] ?? 1) - 1 }));
      if (r.error || !r.id) {
        alert(`${file.name}: ${r.error ?? "올리지 못했습니다."}`);
        continue;
      }
      const id = r.id;
      setFields((list) =>
        list.map((f) =>
          f.id === fieldId && f.type === "image" && f.images.length < WORLD_IMAGES_PER_FIELD ? { ...f, images: [...f.images, id] } : f,
        ),
      );
    }
  }

  return (
    <form action={formAction} className="max-w-6xl">
      <input type="hidden" name="fields" value={JSON.stringify(fields)} />
      {category !== null && <input type="hidden" name="category" value={category} />}
      {tagNames.map((n) => (
        <input key={n} type="hidden" name="tags" value={n} />
      ))}
      {realm !== null && <input type="hidden" name="realm" value={realm} />}
      <input type="hidden" name="importance" value={importance} />
      <input type="hidden" name="links" value={JSON.stringify(links.map((l) => ({ id: l.id, label: l.label })))} />

      <label className="block max-w-xl">
        <FieldLabel>제목</FieldLabel>
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={WORLD_TITLE_MAX}
          required
          className="field mt-2"
        />
      </label>

      {thumb && <ThumbField className="mt-8" current={thumb.id} />}

      <div className="mt-8 max-w-xl">
        <FieldLabel>세계의 분류</FieldLabel>
        <p className="mt-1 text-xs text-muted">글이 속한 세계. 하나만 고를 수 있고, 같은 분류의 글끼리만 연결됩니다.</p>
        <TagPicker
          tags={realms}
          selected={realm === null ? [] : [realm]}
          onChange={(names) => {
            const next = names.at(-1) ?? null;
            setRealm(next);
            // 분류가 바뀌면 다른 분류의 글과의 연결은 뺀다.
            const id = next === null ? null : realms.find((r) => r.name === next)?.id;
            setLinks((list) => list.filter((l) => id !== undefined && l.realmId === id));
          }}
          prefix=""
        />
      </div>

      <div className="mt-8 grid max-w-4xl gap-8 md:grid-cols-2">
        <div>
          <FieldLabel>카테고리</FieldLabel>
          <p className="mt-1 text-xs text-muted">하나만 고를 수 있습니다. 새 이름을 쓰고 Enter 를 누르면 만들어집니다.</p>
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

      <div className="mt-8 max-w-4xl">
        <div>
          <FieldLabel>중요도</FieldLabel>
          <p className="mt-1 text-xs text-muted">높을수록 목록 앞에 놓입니다.</p>
          <div className="seg mt-3 flex w-fit" role="radiogroup" aria-label="중요도">
            {IMPORTANCES.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={importance === n}
                onClick={() => setImportance(n)}
                className={cx(
                  "h-8 w-10 text-sm tabular-nums transition-colors",
                  importance === n ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <LinkPicker
        posts={realmIdNow === undefined ? [] : posts.filter((p) => p.realmId === realmIdNow)}
        realmName={realm}
        unsavedRealm={realmIdNow === undefined}
        links={links}
        onChange={setLinks}
      />

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3 pb-3">
          <div>
            <FieldLabel>
              필드 <span className="tabular-nums">{fields.length}</span>
            </FieldLabel>
            <p className="mt-1 text-xs text-muted">
              넓은 화면에서 4칸 바둑판에 순서대로 놓입니다. 너비·높이를 바꾸면 아래 배치가 바로 바뀝니다.
            </p>
          </div>
          <TemplateBar
            spaceId={spaceId}
            initial={initialTemplates}
            fields={fields}
            onApply={(shapes) => {
              if (fields.length > 0 && !confirm("지금 필드를 지우고 템플릿 구성으로 바꿀까요?")) return;
              setFields(shapes.map(blank));
            }}
          />
        </div>

        {fields.length === 0 ? (
          <p className="py-14 text-center text-sm text-muted">아래에서 필드를 추가하거나 템플릿을 불러오세요.</p>
        ) : (
          <ul className={cx(FIELD_GRID, "mt-6")}>
            {fields.map((f, i) => (
              <li key={f.id} className={cx(fieldCell(f), "box-soft flex flex-col bg-paper p-3 focus-within:ring-2 focus-within:ring-ring/30")}>
                <FieldEditor
                  field={f}
                  first={i === 0}
                  last={i === fields.length - 1}
                  uploading={uploading[f.id] ?? 0}
                  onPatch={(p) => patch(f.id, p)}
                  onMove={(by) => move(f.id, by)}
                  onRemove={() => remove(f.id)}
                  onUpload={(files) => void upload(f.id, files)}
                />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] text-muted">필드 추가</span>
          {WORLD_FIELD_TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              onClick={() => add(t.type)}
              disabled={fields.length >= WORLD_FIELDS_MAX}
              className="h-8 rounded-md bg-wash px-3 text-xs transition-colors hover:bg-line-soft disabled:opacity-40"
            >
              + {t.label}
            </button>
          ))}
        </div>
      </section>

      <SecretFields className="mt-10" initialSecret={initial.secret} hasPassword={initial.hasPassword} />

      <div className="mt-12 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="solid" disabled={pending || busyUploading}>
          {pending ? "저장 중…" : busyUploading ? "이미지 올리는 중…" : submitLabel}
        </Button>
        <ButtonLink href={cancelHref} variant="subtle">
          취소
        </ButtonLink>
        <FormError>{state.error}</FormError>
      </div>
    </form>
  );
}

const IMPORTANCES = Array.from({ length: WORLD_IMPORTANCE_MAX - WORLD_IMPORTANCE_MIN + 1 }, (_, i) => WORLD_IMPORTANCE_MIN + i);

/** 같은 분류의 글을 제목으로 찾아 연결한다 */
function LinkPicker({
  posts,
  realmName,
  unsavedRealm,
  links,
  onChange,
}: {
  posts: WorldPostRef[];
  realmName: string | null;
  unsavedRealm: boolean;
  links: WorldLinkRef[];
  onChange: (links: WorldLinkRef[]) => void;
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const shown = query
    ? posts.filter((p) => !links.some((l) => l.id === p.id) && p.title.toLowerCase().includes(query)).slice(0, 8)
    : [];
  const full = links.length >= WORLD_LINKS_MAX;
  const pick = (p: WorldPostRef) => {
    onChange([...links, { ...p, label: "" }]);
    setQ("");
  };

  return (
    <div className="mt-8 max-w-xl">
      <FieldLabel>
        연결된 글 <span className="tabular-nums">{links.length}</span>
      </FieldLabel>
      <p className="mt-1 text-xs text-muted">
        {unsavedRealm
          ? "새로 만든 분류에는 아직 연결할 글이 없습니다."
          : `「${realmName ?? "분류 없음"}」 안의 글을 제목으로 찾아 연결합니다. 키워드를 적으면 연관성 보드의 선 위에 보입니다. 연결과 키워드는 양쪽 글에 같게 보입니다.`}
      </p>
      {links.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-[12px]">
          {links.map((l) => (
            <li key={l.id} className="chip flex items-center gap-2 py-1 pr-1 pl-2.5">
              <span className="min-w-0 flex-1 truncate">{l.title}</span>
              <input
                value={l.label}
                onChange={(e) => onChange(links.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)))}
                maxLength={WORLD_LINK_LABEL_MAX}
                placeholder="키워드 (예: 동료, 원수)"
                aria-label={`${l.title} 연결 키워드`}
                className="w-40 shrink-0 border-b border-line-soft bg-transparent px-1 py-0.5 text-[12px] placeholder:text-muted/70 focus:border-ink"
              />
              <button
                type="button"
                aria-label={`${l.title} 연결 끊기`}
                onClick={() => onChange(links.filter((x) => x.id !== l.id))}
                className="flex size-5 items-center justify-center text-muted hover:text-danger"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {!unsavedRealm && (
        <div className="relative mt-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (shown[0] && !full) pick(shown[0]);
            }}
            disabled={full}
            placeholder={full ? `${WORLD_LINKS_MAX}개까지` : "연결할 글 제목 검색"}
            aria-label="연결할 글 검색"
            className="field py-1.5 text-sm"
          />
          {query && (
            <ul className="absolute inset-x-0 top-full z-20 mt-1 box-pop overflow-hidden bg-paper">
              {shown.length === 0 ? (
                <li className="px-3 py-2 text-xs text-muted">찾는 글이 없습니다.</li>
              ) : (
                shown.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => pick(p)} className="block w-full px-3 py-2 text-left text-sm hover:bg-wash">
                      {p.title}
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const SPANS = [1, 2, 3, 4] as const;

function FieldEditor({
  field: f,
  first,
  last,
  uploading,
  onPatch,
  onMove,
  onRemove,
  onUpload,
}: {
  field: WorldField;
  first: boolean;
  last: boolean;
  uploading: number;
  onPatch: (p: Partial<WorldField>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onUpload: (files: File[]) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-muted">
        <span className="label-caps text-[10px] text-ink">{typeLabel(f.type)}</span>
        <div className="seg flex" role="group" aria-label="너비">
          {SPANS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={f.span === s}
              title={`너비 ${s === 4 ? "전체" : `${s}/4`}`}
              onClick={() => onPatch({ span: s })}
              className={cx("h-6 px-1.5 tabular-nums transition-colors", f.span === s ? "bg-ink text-paper" : "hover:text-ink")}
            >
              {s === 4 ? "전체" : `${s}/4`}
            </button>
          ))}
        </div>
        {f.type !== "heading" && (
          <label className="flex items-center gap-1" title="넓은 화면에서 차지하는 행 수">
            높이
            <select
              value={f.rows}
              onChange={(e) => onPatch({ rows: Number(e.target.value) as WorldSpan })}
              className="h-6 rounded-md border border-input bg-transparent px-1 tabular-nums"
            >
              {SPANS.map((s) => (
                <option key={s} value={s}>
                  {s}행
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="ml-auto flex items-center">
          <IconButton label="앞으로" disabled={first} onClick={() => onMove(-1)}>
            ←
          </IconButton>
          <IconButton label="뒤로" disabled={last} onClick={() => onMove(1)}>
            →
          </IconButton>
          <IconButton label="필드 삭제" onClick={onRemove} danger>
            ✕
          </IconButton>
        </span>
      </div>

      <input
        value={f.title}
        onChange={(e) => onPatch({ title: e.target.value })}
        maxLength={WORLD_FIELD_TITLE_MAX}
        placeholder={f.type === "heading" ? "소제목" : "필드 제목 (예: 이름, 소속, 외형)"}
        aria-label="필드 제목"
        className={cx("field mt-2 py-1.5", f.type === "heading" ? "text-base font-semibold" : "text-sm")}
      />

      <div className="mt-2 min-h-0 flex-1">
        <ValueEditor field={f} uploading={uploading} onPatch={onPatch} onUpload={onUpload} />
      </div>
    </>
  );
}

const box = "w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm leading-relaxed placeholder:text-muted/70 focus:border-ring";

function ValueEditor({
  field: f,
  uploading,
  onPatch,
  onUpload,
}: {
  field: WorldField;
  uploading: number;
  onPatch: (p: Partial<WorldField>) => void;
  onUpload: (files: File[]) => void;
}) {
  switch (f.type) {
    case "heading":
      return null;
    case "text":
      return (
        <input value={f.text} onChange={(e) => onPatch({ text: e.target.value })} maxLength={WORLD_TEXT_MAX} placeholder="내용" className={box} />
      );
    case "longtext":
      return (
        <AutoTextarea
          value={f.text}
          onChange={(text) => onPatch({ text })}
          maxLength={WORLD_LONGTEXT_MAX}
          placeholder="내용"
          maxHeight="60vh"
          className={cx(box, "min-h-24")}
        />
      );
    case "list":
      return (
        <AutoTextarea
          value={f.items.join("\n")}
          onChange={(v) => onPatch({ items: v.split("\n") })}
          placeholder={"한 줄에 하나씩\n예) 검술\n예) 요리"}
          maxHeight="40vh"
          className={cx(box, "min-h-20")}
        />
      );
    case "link":
      return (
        <div className="space-y-1.5">
          <input
            value={f.url}
            onChange={(e) => onPatch({ url: e.target.value })}
            maxLength={WORLD_URL_MAX}
            type="url"
            inputMode="url"
            placeholder="https://"
            className={box}
          />
          <input
            value={f.label}
            onChange={(e) => onPatch({ label: e.target.value })}
            maxLength={WORLD_FIELD_TITLE_MAX}
            placeholder="표시 이름 (비우면 주소)"
            className={box}
          />
        </div>
      );
    case "image": {
      const full = f.images.length >= WORLD_IMAGES_PER_FIELD;
      return (
        <div>
          {f.images.length > 0 && (
            <ul className="mb-2 grid grid-cols-3 gap-1">
              {f.images.map((id, i) => (
                <li key={id} className="group relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={worldImageUrl(id, 160)} alt="" className="aspect-square w-full bg-wash object-cover" />
                  <span className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/60 text-[11px] text-paper opacity-100 md:opacity-0 md:group-hover:opacity-100">
                    <button type="button" aria-label="앞으로" disabled={i === 0} className="px-1.5 disabled:opacity-30"
                      onClick={() => onPatch({ images: swap(f.images, i, i - 1) })}>←</button>
                    <button type="button" aria-label="이미지 빼기" className="px-1.5"
                      onClick={() => onPatch({ images: f.images.filter((x) => x !== id) })}>✕</button>
                    <button type="button" aria-label="뒤로" disabled={i === f.images.length - 1} className="px-1.5 disabled:opacity-30"
                      onClick={() => onPatch({ images: swap(f.images, i, i + 1) })}>→</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <label
            className={cx(
              "flex h-16 cursor-pointer items-center justify-center rounded-lg bg-wash/70 text-xs text-muted transition-colors hover:bg-wash hover:text-ink",
              full && "pointer-events-none opacity-40",
            )}
          >
            {uploading > 0 ? (
              <span className="flex items-center gap-1.5">
                <Spinner />
                올리는 중… {uploading}장
              </span>
            ) : full ? `${WORLD_IMAGES_PER_FIELD}장까지` : "+ 이미지 고르기"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              disabled={full}
              className="sr-only"
              onChange={(e) => {
                onUpload([...(e.target.files ?? [])].slice(0, WORLD_IMAGES_PER_FIELD - f.images.length));
                e.target.value = "";
              }}
            />
          </label>
        </div>
      );
    }
  }
}

function swap<T>(list: T[], i: number, j: number) {
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function IconButton({
  label,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cx("flex size-6 items-center justify-center disabled:opacity-30", danger ? "hover:text-danger" : "hover:text-ink")}
    >
      {children}
    </button>
  );
}

/** 템플릿 불러오기 / 지금 구성을 템플릿으로 저장 / 템플릿 지우기 */
function TemplateBar({
  spaceId,
  initial,
  fields,
  onApply,
}: {
  spaceId: number;
  initial: WorldTemplate[];
  fields: WorldField[];
  onApply: (shapes: WorldFieldShape[]) => void;
}) {
  const [templates, setTemplates] = useState(initial);
  const [picked, setPicked] = useState<number | "">("");
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const current = templates.find((t) => t.id === picked);

  function save() {
    const n = name.trim();
    if (!n) return;
    if (templates.some((t) => t.name === n) && !confirm(`"${n}" 템플릿을 지금 구성으로 덮어쓸까요?`)) return;
    start(async () => {
      const r = await saveWorldTemplate(spaceId, n, fields.map(shapeOf));
      setError(r.error);
      if (r.templates) {
        setTemplates(r.templates);
        setPicked(r.templates.find((t) => t.name === n)?.id ?? "");
        setSaving(false);
        setName("");
      }
    });
  }

  function remove() {
    if (!current || !confirm(`"${current.name}" 템플릿을 지울까요? 이미 쓴 글은 바뀌지 않습니다.`)) return;
    start(async () => {
      const r = await deleteWorldTemplate(current.id);
      setError(r.error);
      if (r.templates) {
        setTemplates(r.templates);
        setPicked("");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {saving ? (
        <>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              } else if (e.key === "Escape") setSaving(false);
            }}
            maxLength={WORLD_TEMPLATE_NAME_MAX}
            placeholder="템플릿 이름 (예: 인물)"
            autoFocus
            className="field w-44 py-1.5 text-xs"
          />
          <Button size="sm" variant="solid" onClick={save} disabled={pending || !name.trim()}>
            저장
          </Button>
          <Button size="sm" variant="subtle" onClick={() => setSaving(false)}>
            취소
          </Button>
        </>
      ) : (
        <>
          <select
            value={picked}
            onChange={(e) => setPicked(e.target.value ? Number(e.target.value) : "")}
            aria-label="템플릿"
            className="h-8 rounded-md border border-input bg-transparent px-2"
          >
            <option value="">템플릿 고르기{templates.length === 0 ? " (없음)" : ""}</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · 필드 {t.fields.length}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" disabled={!current} onClick={() => current && onApply(current.fields)}>
            불러오기
          </Button>
          {current && (
            <Button size="sm" variant="subtle" disabled={pending} onClick={remove}>
              삭제
            </Button>
          )}
          <Button size="sm" variant="subtle" disabled={fields.length === 0} onClick={() => setSaving(true)}>
            지금 구성을 템플릿으로 저장
          </Button>
        </>
      )}
      {error && <FormError className="w-full text-xs">{error}</FormError>}
    </div>
  );
}
