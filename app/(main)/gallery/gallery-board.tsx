"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { animate, stagger } from "animejs";
import { useDropzone } from "react-dropzone";
import { Spinner } from "@/app/components/spinner";
import { cn } from "@/lib/utils";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { EditButton } from "@/app/components/category-bar";
import { EmptyState } from "@/app/components/empty-state";
import { FieldHint, FieldLabel, FormError } from "@/app/components/field";
import { GalleryViewer } from "@/app/components/gallery-viewer";
import { playPageFlip } from "@/lib/sfx";
import { IMAGE_DROP_ACCEPT, imageRejectMessage } from "@/lib/image-drop";
import { formatLogDate } from "@/lib/time";
import {
  GALLERY_PAGE_SIZE,
  clampPage,
  getGalleryViewMode,
  getUploadFolded,
  pageCount,
  pageNumbers,
  pageSlice,
  setGalleryViewMode,
  setUploadFolded,
  subscribeGalleryViewMode,
  subscribeUploadFolded,
} from "@/lib/gallery-paging";
import {
  GALLERY_CAPTION_MAX,
  GALLERY_MAX_MB,
  GALLERY_PHOTOS_MAX,
  GALLERY_TAG_MAX,
  galleryImageUrl,
  type GalleryItem,
  type GalleryLogRef,
  type GalleryTag,
} from "@/lib/types";
import { ReactionBar } from "@/app/components/reaction-bar";
import { useReadOnly } from "@/app/components/read-only";
import { LockMark, SecretFields, SecretGate, type SecretInput } from "@/app/components/secret";
import {
  addGalleryImage,
  addGalleryPhoto,
  deleteGalleryImage,
  deleteGalleryPhoto,
  renameGalleryTag,
  toggleGalleryReaction,
  updateGalleryImage,
} from "./actions";
import { LogPicker } from "./log-picker";
import { TagPicker } from "./tag-picker";

type Props = {
  spaceId: number;
  images: GalleryItem[];
  logs: GalleryLogRef[];
  tags: GalleryTag[];
  meId: number;
  filter: GalleryLogRef | null;
  tagFilter: GalleryTag | null;
  /** 처음에 열어 둘 게시물 (?image= 로 들어온 경우) */
  initialOpenId: number | null;
};

export function GalleryBoard({ spaceId, images, logs, tags, meId, filter, tagFilter, initialOpenId }: Props) {
  // 배포용: 이 갤러리 게시판의 주소 (태그 거르기 링크에 붙인다)
  const base = `/gallery?s=${spaceId}`;
  const [openId, setOpenId] = useState<number | null>(initialOpenId);
  const open = images.find((i) => i.id === openId) ?? null;
  const ref = useRef<HTMLUListElement>(null);
  // 방문자는 보기와 이모지 반응만 한다. 올리기·고치기·지우기 칸은 숨긴다.
  const readOnly = useReadOnly();

  // 셔플한 순서. 이 화면에만 두고 어디에도 저장하지 않아서, 새로고침하거나 새로 들어오면 원래 순서로 돌아온다.
  // 어떤 필터에서 섞었는지 같이 기억해, 필터가 바뀌면 원래 순서부터 다시 보여 준다.
  const view = `${filter?.id ?? ""}/${tagFilter?.id ?? ""}`;
  const [shuffled, setShuffled] = useState<{ view: string; ids: number[] } | null>(null);
  // 페이징 모드의 지금 쪽. 필터를 바꾸거나 섞으면 첫 쪽부터 본다.
  const [pageAt, setPageAt] = useState({ view, page: 1 });
  const shown = useMemo(() => {
    if (!shuffled || shuffled.view !== view) return images;
    const byId = new Map(images.map((i) => [i.id, i]));
    const placed = new Set(shuffled.ids);
    // 섞은 뒤에 새로 올린 이미지는 맨 앞에, 지운 이미지는 빼고 나머지는 섞은 순서대로.
    return [
      ...images.filter((i) => !placed.has(i.id)),
      ...shuffled.ids.flatMap((id) => byId.get(id) ?? []),
    ];
  }, [images, shuffled, view]);

  function shuffle() {
    const current = shown.map((i) => i.id);
    let next = current;
    // 매번 지금과 다른 순서가 나오도록, 같으면 다시 섞는다.
    for (let tries = 0; tries < 10 && next.every((id, i) => id === current[i]); tries++) {
      next = [...current];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
    }
    // 섞인 카드가 다시 차례로 떠오르게 한다.
    seen.current.clear();
    setShuffled({ view, ids: next });
    setPageAt({ view, page: 1 });
  }

  // 보기 방식: 스크롤(기본) 또는 20개씩 페이징. 서버에선 저장값을 모르므로 스크롤로 그렸다가 브라우저에서 맞춘다.
  const mode = useSyncExternalStore(subscribeGalleryViewMode, getGalleryViewMode, () => "scroll" as const);
  const paged = mode === "paged";
  // 지워서 쪽이 줄면 마지막 쪽으로 맞춘다.
  const page = clampPage(pageAt.view === view ? pageAt.page : 1, shown.length);
  const pages = pageCount(shown.length);
  const visible = useMemo(() => (paged ? pageSlice(shown, page) : shown), [paged, shown, page]);

  function goPage(p: number) {
    setPageAt({ view, page: clampPage(p, shown.length) });
    // 목록 머리가 화면 위로 올라가 있으면 거기로 돌아간다
    const top = ref.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // 처음 보이는 카드(첫 화면, 새로 올린 이미지)만 살짝 아래에서 차례로 떠오른다.
  const seen = useRef(new Set<number>());
  useLayoutEffect(() => {
    const cards = [...(ref.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])].filter(
      (el) => !seen.current.has(Number(el.dataset.card)),
    );
    for (const el of cards) seen.current.add(Number(el.dataset.card));
    if (!cards.length) return;
    animate(cards, {
      opacity: [0, 1],
      translateY: [18, 0],
      delay: stagger(45, { start: 40 }),
      duration: 800,
      ease: "outExpo",
    });
  }, [visible]);

  return (
    <>
      {!readOnly && <UploadForm spaceId={spaceId} logs={logs} tags={tags} initialLogs={filter ? [filter.id] : []} />}

      {(tags.length > 0 || images.length > 1) && (
        <div className="mt-10 flex items-start gap-3">
          {tags.length > 0 && (
            <nav aria-label="태그로 거르기" className="flex flex-1 flex-wrap items-center gap-1.5 text-[12px]">
              <TagLink href={base} on={!filter && !tagFilter}>
                전체
              </TagLink>
              {tags.map((t) => (
                <TagLink key={t.id} href={`${base}&tag=${t.id}`} on={tagFilter?.id === t.id}>
                  #{t.name}
                </TagLink>
              ))}
              <EditButton categories={tags} actions={{ rename: renameGalleryTag }} maxLength={GALLERY_TAG_MAX} label="태그" />
            </nav>
          )}
          {images.length > GALLERY_PAGE_SIZE && (
            <button
              type="button"
              onClick={() => setGalleryViewMode(paged ? "scroll" : "paged")}
              aria-pressed={paged}
              aria-label={paged ? "스크롤로 보기" : `${GALLERY_PAGE_SIZE}개씩 쪽으로 보기`}
              title={paged ? "스크롤로 보기" : `${GALLERY_PAGE_SIZE}개씩 쪽으로 보기`}
              className={`ml-auto flex size-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-wash hover:text-ink ${
                paged ? "text-ink" : "text-muted"
              }`}
            >
              {paged ? <ScrollIcon /> : <PagesIcon />}
            </button>
          )}
          {images.length > 1 && (
            <button
              type="button"
              onClick={shuffle}
              aria-label="순서 섞기"
              title="순서 섞기 (새로고침하면 원래대로)"
              className={`flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink ${
                images.length > GALLERY_PAGE_SIZE ? "" : "ml-auto"
              }`}
            >
              <ShuffleIcon />
            </button>
          )}
        </div>
      )}

      {filter && (
        <div className="mt-10 flex items-center gap-3 text-[13px]">
          <span className="text-muted">이어진 로그</span>
          <Link href={`/log/${filter.id}`} className="underline underline-offset-4">
            {formatLogDate(filter.logDate)} {filter.title ?? "무제"}
          </Link>
          <Link href={base} className="label-caps text-[10px] text-muted hover:text-ink">
            전체 보기 ×
          </Link>
        </div>
      )}

      {images.length === 0 ? (
        <EmptyState>
          {filter
            ? "이 로그에 이어진 이미지가 없습니다."
            : tagFilter
              ? "이 태그가 붙은 이미지가 없습니다."
              : "아직 올린 이미지가 없습니다."}
        </EmptyState>
      ) : (
        // 원본 비율을 살려 세로로 흘러가는 벽돌 배치
        <>
          <ul ref={ref} className="mt-10 scroll-mt-6 columns-2 gap-4 sm:columns-3 xl:columns-4">
            {visible.map((img) =>
              img.locked ? (
                // 읽을 수 없는 비밀 게시물: 이미지 대신 자물쇠 칸 (비밀번호가 있으면 여기서 연다)
                <li key={img.id} data-card={img.id} className="mb-4 break-inside-avoid box-soft overflow-hidden bg-paper">
                  <SecretGate kind="gallery" id={img.id} hasPassword={img.hasPassword} compact />
                </li>
              ) : (
              // 반응 줄은 버튼 안에 넣을 수 없어서, 카드 모양은 바깥 칸에 두고 버튼과 반응 줄을 나란히 담는다.
              <li
                key={img.id}
                data-card={img.id}
                className="mb-4 break-inside-avoid box-soft box-soft-hover overflow-hidden bg-paper"
              >
                <button
                  onClick={() => {
                    void playPageFlip();
                    setOpenId(img.id);
                  }}
                  className="block w-full text-left"
                >
                  <CardCover image={img} />
                  {(img.secret || img.caption || img.logs.length > 0 || img.tags.length > 0) && (
                    <div className="px-3 py-2.5">
                      {(img.secret || img.caption) && (
                        <p className="line-clamp-2 text-[13px] leading-snug">
                          {img.secret && <LockMark className="mr-1.5 text-muted" />}
                          {img.caption}
                        </p>
                      )}
                      {img.logs.length > 0 && (
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {img.logs.map((l) => l.title ?? "무제").join(" · ")}
                        </p>
                      )}
                      {img.tags.length > 0 && (
                        <p className="mt-0.5 truncate text-[11px] text-muted">{img.tags.map((t) => `#${t.name}`).join(" ")}</p>
                      )}
                    </div>
                  )}
                </button>
                <ReactionBar
                  className="px-2 pt-0.5 pb-2"
                  reactions={img.reactions}
                  meId={meId}
                  onToggle={async (key) => {
                    await toggleGalleryReaction(img.id, key).catch(() => undefined);
                  }}
                />
              </li>
              ),
            )}
          </ul>
          {paged && pages > 1 && <Pager page={page} pages={pages} total={shown.length} onGo={goPage} />}
        </>
      )}

      <GalleryViewer
        image={open}
        onClose={() => setOpenId(null)}
        aside={
          open && (
            <EditPanel
              key={open.id}
              image={open}
              logs={logs}
              tags={tags}
              base={base}
              mine={open.uploaderId === meId}
              meId={meId}
              onClose={() => setOpenId(null)}
            />
          )
        }
      />
    </>
  );
}

/** 목록 카드의 대표(첫 장) 이미지. 미리보기 필터면 강하게 흐리고, 여러 장이면 +N 을 붙인다. */
function CardCover({ image }: { image: GalleryItem }) {
  const [first] = image.photos;
  const more = image.photos.length - 1;
  return (
    <div className="relative overflow-hidden bg-wash/40">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={galleryImageUrl(first.id, 480)}
        alt={image.blur ? "" : (image.caption ?? "")}
        width={first.width}
        height={first.height}
        loading="lazy"
        // 흐린 가장자리가 비치지 않게 살짝 키운다.
        className={`block h-auto w-full ${image.blur ? "scale-125 blur-2xl" : ""}`}
      />
      {image.blur && (
        <span className="label-caps absolute inset-0 flex items-center justify-center text-[10px] text-ink/70">
          Filtered
        </span>
      )}
      {more > 0 && (
        <span
          aria-label={`이미지 ${more}장 더 있음`}
          className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-ink/75 px-2.5 py-1 text-[11px] leading-none text-paper tabular-nums backdrop-blur-sm"
        >
          <PlusIcon />
          {more}
        </span>
      )}
    </div>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 1v8M1 5h8" />
    </svg>
  );
}

/** 쪽 번호 줄. 이전·다음과 번호(가운데는 … 로 줄임). */
function Pager({ page, pages, total, onGo }: { page: number; pages: number; total: number; onGo: (p: number) => void }) {
  const from = (page - 1) * GALLERY_PAGE_SIZE + 1;
  const to = Math.min(page * GALLERY_PAGE_SIZE, total);
  const btn = "flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 transition-colors disabled:opacity-30";
  return (
    <nav aria-label="갤러리 쪽" className="mt-8 flex flex-col items-center gap-2 text-[12px]">
      <div className="flex flex-wrap items-center justify-center gap-1">
        <button type="button" onClick={() => onGo(page - 1)} disabled={page <= 1} aria-label="이전 쪽" className={`${btn} text-muted enabled:hover:bg-wash enabled:hover:text-ink`}>
          ‹
        </button>
        {pageNumbers(page, pages).map((p, i) =>
          p === "…" ? (
            <span key={`gap${i}`} className="px-1 text-muted">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onGo(p)}
              aria-current={p === page ? "page" : undefined}
              className={`${btn} tabular-nums ${p === page ? "bg-ink text-paper" : "hover:bg-wash"}`}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" onClick={() => onGo(page + 1)} disabled={page >= pages} aria-label="다음 쪽" className={`${btn} text-muted enabled:hover:bg-wash enabled:hover:text-ink`}>
          ›
        </button>
      </div>
      <span className="text-[11px] text-muted tabular-nums">
        {from}–{to} / {total}
      </span>
    </nav>
  );
}

/** 겹친 두 장: 쪽으로 보기 */
function PagesIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
      <rect x="4.5" y="1.5" width="9" height="11" rx="1.5" />
      <path d="M2.5 4.5v8.5a1.5 1.5 0 0 0 1.5 1.5h7.5" />
    </svg>
  );
}

/** 세로로 이어진 줄과 아래 화살표: 스크롤로 보기 */
function ScrollIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 2.5h11M2.5 6h11M2.5 9.5h6" />
      <path d="M12 9v5.5M9.8 12.3l2.2 2.2 2.2-2.2" />
    </svg>
  );
}

/** 엇갈린 두 화살표: 순서 섞기 */
function ShuffleIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M1.5 4.5h3c3.5 0 3.5 7 7 7h3M1.5 11.5h3c3.5 0 3.5-7 7-7h3" />
      <path d="M12.5 2.5l2 2-2 2M12.5 9.5l2 2-2 2" />
    </svg>
  );
}

function TagLink({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`rounded-full border px-2.5 py-1 transition-colors ${on ? "border-transparent bg-ink text-paper" : "border-transparent bg-wash hover:bg-line-soft"}`}
    >
      {children}
    </Link>
  );
}

type Picked = { key: string; file: File };

/** 고른 파일 미리보기 주소. 목록에서 빠지거나 화면을 떠나면 돌려준다. */
function usePicked() {
  const [files, setFiles] = useState<Picked[]>([]);
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const set = urls.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function add(list: File[], room: number) {
    if (!list.length) return;
    const next = [...list].slice(0, Math.max(0, room)).map((file) => {
      const key = URL.createObjectURL(file);
      urls.current.add(key);
      return { key, file };
    });
    setFiles((cur) => [...cur, ...next]);
  }
  function remove(key: string) {
    URL.revokeObjectURL(key);
    urls.current.delete(key);
    setFiles((cur) => cur.filter((f) => f.key !== key));
  }
  function clear() {
    files.forEach((f) => URL.revokeObjectURL(f.key));
    urls.current.clear();
    setFiles([]);
  }
  return { files, add, remove, clear };
}

function UploadForm({ spaceId, logs, tags, initialLogs }: { spaceId: number; logs: GalleryLogRef[]; tags: GalleryTag[]; initialLogs: number[] }) {
  const picked = usePicked();
  const { files } = picked;
  const [tagged, setTagged] = useState(initialLogs);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const initialRef = useRef(initialLogs);
  // 올리고 나면 비밀글 칸도 처음 상태로 돌린다
  const [uploaded, setUploaded] = useState(0);
  // 접어 둘 수 있다. 접어도 칸은 그대로 남아 고르던 이미지·적던 글이 사라지지 않는다. 서버에선 펼친 모양으로 그린다.
  const folded = useSyncExternalStore(subscribeUploadFolded, getUploadFolded, () => false);

  function submit(form: HTMLFormElement) {
    if (files.length === 0) return setError("이미지를 고르세요.");
    const data = new FormData(form);
    data.set("image", files[0].file);
    data.set("space", String(spaceId));
    const list = files;
    start(async () => {
      setError(undefined);
      setProgress(list.length > 1 ? `1 / ${list.length}` : null);
      const res = await addGalleryImage(data);
      if (res.error || !res.id) {
        setError(res.error);
        setProgress(null);
        return;
      }
      // 나머지 장은 요청 크기 제한에 걸리지 않게 한 장씩 붙인다.
      for (let i = 1; i < list.length; i++) {
        setProgress(`${i + 1} / ${list.length}`);
        const one = new FormData();
        one.set("imageId", String(res.id));
        one.set("image", list[i].file);
        const r = await addGalleryPhoto(one);
        if (r.error) {
          setError(`${list.length}장 중 ${i}장만 올렸습니다. ${r.error}`);
          break;
        }
      }
      setProgress(null);
      // 올리고 나면 칸을 비운다. (보고 있던 로그 필터는 다음 업로드에도 그대로 둔다)
      form.reset();
      picked.clear();
      setTagged(initialRef.current);
      setTagNames([]);
      setUploaded((n) => n + 1);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
      className={cn("flex flex-wrap items-start box-soft p-4 md:p-5", folded ? "gap-0" : "gap-6")}
    >
      <button
        type="button"
        onClick={() => setUploadFolded(!folded)}
        aria-expanded={!folded}
        aria-controls="gallery-upload-fields"
        className="-m-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2 rounded-md p-1.5 text-left text-sm font-medium transition-colors hover:bg-wash/60"
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className={cn("size-3.5 text-muted transition-transform duration-200", folded && "-rotate-90")}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
        이미지 올리기
        {folded && files.length > 0 && <span className="text-xs font-normal text-muted tabular-nums">고른 이미지 {files.length}장</span>}
        <span className="ml-auto text-xs font-normal text-muted">{folded ? "펼치기" : "접기"}</span>
      </button>
      {/* 접으면 숨기기만 한다 (contents: 안의 칸들이 원래처럼 form 의 flex 줄에 놓인다) */}
      <div id="gallery-upload-fields" className={folded ? "hidden" : "contents"}>
      {tagged.map((id) => (
        <input key={id} type="hidden" name="logs" value={id} />
      ))}
      {tagNames.map((n) => (
        <input key={n} type="hidden" name="tags" value={n} />
      ))}

      <div className="w-full sm:w-[17rem]">
        <PhotoPicker
          files={files}
          disabled={pending}
          max={GALLERY_PHOTOS_MAX}
          onAdd={(list) => {
            picked.add(list, GALLERY_PHOTOS_MAX - files.length);
            setError(undefined);
          }}
          onRemove={picked.remove}
          onReject={setError}
        />
        <FieldHint className="mt-2">
          여러 장 가능 · 첫 장이 대표 · {files.length}/{GALLERY_PHOTOS_MAX}
        </FieldHint>
      </div>

      <div className="flex min-w-0 flex-1 basis-[16rem] flex-col gap-5">
        <label className="block">
          <FieldLabel>설명</FieldLabel>
          <input name="caption" maxLength={GALLERY_CAPTION_MAX} placeholder="선택" className="field mt-2" />
          <FieldHint>PNG · JPG · WEBP · GIF · 한 장당 {GALLERY_MAX_MB}MB</FieldHint>
        </label>
        <BlurCheckbox name="blur" />
        <SecretFields key={uploaded} />
        <div>
          <FieldLabel>
            이어진 로그 <span className="tabular-nums">{tagged.length}</span>
          </FieldLabel>
          <LogPicker logs={logs} selected={tagged} onChange={setTagged} />
        </div>
        <div>
          <FieldLabel>
            태그 <span className="tabular-nums">{tagNames.length}</span>
          </FieldLabel>
          <TagPicker tags={tags} selected={tagNames} onChange={setTagNames} />
        </div>
      </div>

      <div className="flex w-full items-center justify-end gap-3 sm:w-auto sm:self-end">
        <FormError>{error}</FormError>
        <Button type="submit" variant="solid" disabled={pending}>
          {pending && <Spinner />}
          {pending ? (progress ? `올리는 중 ${progress}` : "올리는 중…") : "올리기"}
        </Button>
      </div>
      </div>
    </form>
  );
}

/**
 * 고른 이미지 섬네일 줄 + 더하기 칸. 비어 있으면 더하기 칸이 크게 나온다.
 * 칸 전체에 파일을 끌어다 놓아도 되고, 더하기 칸을 누르면 파일 선택 창이 열린다.
 */
function PhotoPicker({
  files,
  disabled,
  max,
  minKeep = 0,
  onAdd,
  onRemove,
  onReject,
}: {
  files: { key: string; src?: string }[];
  disabled?: boolean;
  max: number;
  /** 이 장수 이하로는 뺄 수 없다 */
  minKeep?: number;
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  /** 형식이 안 맞거나 너무 큰 파일을 놓았을 때 */
  onReject?: (message: string) => void;
}) {
  const full = files.length >= max;
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: IMAGE_DROP_ACCEPT,
    maxSize: GALLERY_MAX_MB * 1024 * 1024,
    multiple: true,
    disabled: disabled || full,
    noClick: true, // 섬네일의 빼기 버튼을 눌러도 선택 창이 뜨지 않게, 여는 건 더하기 칸만
    noKeyboard: true,
    onDrop: (accepted, rejected) => {
      if (accepted.length) onAdd(accepted);
      if (rejected.length) onReject?.(imageRejectMessage(rejected, GALLERY_MAX_MB));
    },
  });

  return (
    <div
      {...getRootProps({
        className: `relative -m-1.5 p-1.5 outline-offset-2 transition-colors ${
          isDragActive ? "bg-wash outline-2 outline-dashed outline-ink" : ""
        }`,
      })}
    >
      <input {...getInputProps()} />
      <ul className="flex flex-wrap gap-2">
        {files.map((f, i) => (
          <li key={f.key} className="relative size-[4.25rem] rounded-md bg-wash/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.src ?? f.key} alt="" className="size-full object-cover" />
            {i === 0 && <span className="absolute bottom-0 left-0 bg-ink/75 px-1 text-[10px] text-paper">대표</span>}
            {files.length > minKeep && (
              <button
                type="button"
                onClick={() => onRemove(f.key)}
                disabled={disabled}
                aria-label={`${i + 1}번째 이미지 빼기`}
                className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-paper text-[12px] shadow-md leading-none hover:bg-ink hover:text-paper disabled:opacity-50"
              >
                ×
              </button>
            )}
          </li>
        ))}
        {!full && (
          <li>
            <button
              type="button"
              onClick={open}
              disabled={disabled}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg bg-wash/70 text-xs text-muted transition-colors hover:bg-wash disabled:opacity-50 ${
                files.length ? "size-[4.25rem]" : "size-32"
              }`}
            >
              + 이미지
              {!files.length && <span className="text-[10px]">또는 끌어다 놓기</span>}
            </button>
          </li>
        )}
      </ul>
      {isDragActive && (
        <span className="label-caps pointer-events-none absolute inset-0 flex items-center justify-center bg-paper/70 text-[11px] text-ink">
          여기에 놓기
        </span>
      )}
    </div>
  );
}

/** 미리보기 필터: 목록·로그 섬네일에서 흐리게 가린다. */
function BlurCheckbox({ name, checked, onChange }: { name?: string; checked?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <label className="flex w-fit cursor-pointer items-start gap-2 text-[13px]">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={onChange && ((e) => onChange(e.target.checked))}
        className="mt-0.5 size-4 accent-ink"
      />
      <span>
        미리보기 필터
        <span className="block text-[11px] text-muted">목록과 로그 섬네일을 흐리게 가립니다. 크게 볼 때는 그대로 보입니다.</span>
      </span>
    </label>
  );
}

function EditPanel({
  image,
  logs,
  tags,
  base,
  mine,
  meId,
  onClose,
}: {
  image: GalleryItem;
  logs: GalleryLogRef[];
  tags: GalleryTag[];
  /** 이 갤러리 게시판 주소 (태그 링크) */
  base: string;
  mine: boolean;
  meId: number;
  /** 삭제했거나 태그로 거르러 갈 때 뷰어를 닫는다 */
  onClose: () => void;
}) {
  const [caption, setCaption] = useState(image.caption ?? "");
  const [tagged, setTagged] = useState(() => image.logs.map((l) => l.id));
  const [tagNames, setTagNames] = useState(() => image.tags.map((t) => t.name));
  const [blur, setBlur] = useState(image.blur);
  const [secret, setSecret] = useState<SecretInput>({ secret: image.secret, password: "", clear: false });
  // 저장하면 비밀번호 칸을 비운다
  const [saved, setSaved] = useState(0);
  const [photoProgress, setPhotoProgress] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  // 방문자는 반응·이어진 로그·태그만 보고, 고치는 칸은 보지 않는다.
  const readOnly = useReadOnly();

  const dirty =
    caption.replace(/\s+/g, " ").trim() !== (image.caption ?? "") ||
    tagged.length !== image.logs.length ||
    tagged.some((id) => !image.logs.some((l) => l.id === id)) ||
    tagNames.length !== image.tags.length ||
    tagNames.some((n) => !image.tags.some((t) => t.name === n)) ||
    blur !== image.blur ||
    secret.secret !== image.secret ||
    (secret.secret && (secret.password !== "" || secret.clear));

  function addPhotos(list: File[]) {
    const room = GALLERY_PHOTOS_MAX - image.photos.length;
    const picked = list.slice(0, Math.max(0, room));
    if (!picked.length) return;
    start(async () => {
      setError(undefined);
      for (let i = 0; i < picked.length; i++) {
        setPhotoProgress(`${i + 1} / ${picked.length}`);
        const one = new FormData();
        one.set("imageId", String(image.id));
        one.set("image", picked[i]);
        const r = await addGalleryPhoto(one);
        if (r.error) {
          setError(r.error);
          break;
        }
      }
      setPhotoProgress(null);
    });
  }

  return (
    <div className="flex flex-col gap-4 border-t border-line-soft pt-4">
      <ReactionBar
        reactions={image.reactions}
        meId={meId}
        onToggle={async (key) => {
          const r = await toggleGalleryReaction(image.id, key).catch(() => ({ error: "실패했습니다." }));
          if (r.error) setError(r.error);
        }}
      />
      {image.logs.length > 0 && (
        <ul className="flex flex-col gap-1 text-[13px]">
          {image.logs.map((l) => (
            <li key={l.id}>
              <Link href={`/log/${l.id}`} className="hover:underline hover:underline-offset-4">
                <span className="text-muted tabular-nums">{formatLogDate(l.logDate)}</span> {l.title ?? "무제"} →
              </Link>
            </li>
          ))}
        </ul>
      )}
      {image.tags.length > 0 && (
        <ul className="flex flex-wrap gap-x-2 gap-y-1 text-[13px]">
          {image.tags.map((t) => (
            <li key={t.id}>
              <Link href={`${base}&tag=${t.id}`} onClick={onClose} className="hover:underline hover:underline-offset-4">
                #{t.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {readOnly ? (
        <>
          <FormError>{error}</FormError>
          <span className="text-[11px] text-muted">{image.uploaderName ?? "알 수 없음"} 님이 올림</span>
        </>
      ) : (
        <>
          {mine && (
            <div>
              <FieldLabel>
                이미지 <span className="tabular-nums">{image.photos.length}</span>
                {photoProgress && <span className="ml-2 normal-case">올리는 중 {photoProgress}</span>}
              </FieldLabel>
              <div className="mt-2">
                <PhotoPicker
                  files={image.photos.map((ph) => ({ key: String(ph.id), src: galleryImageUrl(ph.id, 160) }))}
                  disabled={pending}
                  max={GALLERY_PHOTOS_MAX}
                  minKeep={1}
                  onAdd={addPhotos}
                  onReject={setError}
                  onRemove={(key) =>
                    start(async () => {
                      const r = await deleteGalleryPhoto(Number(key));
                      setError(r.error);
                    })
                  }
                />
              </div>
            </div>
          )}
          <BlurCheckbox checked={blur} onChange={setBlur} />
          <SecretFields key={saved} initialSecret={secret.secret} hasPassword={image.hasPassword} onChange={setSecret} />
          <label className="block">
            <FieldLabel>설명</FieldLabel>
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={GALLERY_CAPTION_MAX}
              className="field mt-2"
            />
          </label>
          <div>
            <FieldLabel>
              이어진 로그 <span className="tabular-nums">{tagged.length}</span>
            </FieldLabel>
            <LogPicker logs={logs} selected={tagged} onChange={setTagged} />
          </div>
          <div>
            <FieldLabel>
              태그 <span className="tabular-nums">{tagNames.length}</span>
            </FieldLabel>
            <TagPicker tags={tags} selected={tagNames} onChange={setTagNames} />
          </div>
          <FormError>{error}</FormError>
          <div className="flex items-center justify-between gap-2">
            {mine ? (
              <button type="button" onClick={() => setConfirming(true)} className="text-[12px] text-muted hover:text-danger">
                삭제
              </button>
            ) : (
              <span className="text-[11px] text-muted">{image.uploaderName ?? "알 수 없음"} 님이 올림</span>
            )}
            <Button
              variant="solid"
              size="sm"
              disabled={!dirty || pending}
              onClick={() =>
                start(async () => {
                  const res = await updateGalleryImage(image.id, { caption, logIds: tagged, tags: tagNames, blur, secret });
                  setError(res.error);
                  if (!res.error) {
                    setSecret((s) => ({ ...s, password: "", clear: false }));
                    setSaved((n) => n + 1);
                  }
                })
              }
            >
              {pending ? "저장 중…" : "저장"}
            </Button>
          </div>
          <ConfirmDialog
            open={confirming}
            title="이 이미지를 삭제할까요?"
            message="이어 둔 로그에서도 사라집니다."
            pending={pending}
            onCancel={() => setConfirming(false)}
            onConfirm={() =>
              start(async () => {
                const res = await deleteGalleryImage(image.id);
                setConfirming(false);
                if (res.error) setError(res.error);
                else onClose();
              })
            }
          />
        </>
      )}
    </div>
  );
}
