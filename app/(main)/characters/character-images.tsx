"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Spinner } from "@/app/components/spinner";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint, FieldLabel, FormError } from "@/app/components/field";
import {
  CHARACTER_IMAGE_KEYWORD_MAX,
  characterImageUrl,
  type CharacterImage,
  type CharacterImageKind,
} from "@/lib/types";
import {
  addCharacterImage,
  deleteCharacterImage,
  renameCharacterImage,
  updateCharacterImageCrop,
  type CharacterFormState,
} from "./actions";
import { StandingCrop } from "./standing-crop";

const KIND_LABEL: Record<CharacterImageKind, string> = { standing: "스탠딩", profile: "프로필" };

/**
 * 수정 화면 아래의 추가 이미지(표정·포즈) 관리.
 * 키워드는 로그 작성 칸에 태그로 나와서, 글마다 골라 쓸 수 있다.
 */
export function CharacterImages({ characterId, images }: { characterId: number; images: CharacterImage[] }) {
  return (
    <section className="mt-16 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Expressions</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        상태별 스탠딩·프로필 이미지를 여러 장 등록할 수 있습니다. 등록한 키워드는 로그 작성 칸에 태그로 나와서, 글을 쓸 때 골라
        쓸 수 있습니다.
      </p>

      <AddImageForm characterId={characterId} />

      {(["standing", "profile"] as const).map((kind) => {
        const list = images.filter((i) => i.kind === kind);
        return (
          <div key={kind} className="mt-10">
            <FieldLabel>
              {KIND_LABEL[kind]} <span className="tabular-nums">{list.length}</span>
            </FieldLabel>
            {list.length === 0 ? (
              <p className="mt-3 text-xs text-muted">아직 없습니다.</p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-4">
                {list.map((img) => (
                  <ImageCard key={img.id} image={img} />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

function AddImageForm({ characterId }: { characterId: number }) {
  const [state, action, pending] = useActionState<CharacterFormState, FormData>(addCharacterImage, {});
  const [kind, setKind] = useState<CharacterImageKind>("standing");
  const [preview, setPreview] = useState<string | null>(null);
  // 배포용: 스탠딩이 모바일에서 좌우로 잘릴 때 가운데로 둘 가로 위치
  const [cropX, setCropX] = useState(50);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  // 올리고 나면 칸을 비운다. (state.ok 는 성공할 때마다 새 시각이다)
  const [clearedAt, setClearedAt] = useState(state.ok);
  if (state.ok !== clearedAt) {
    setClearedAt(state.ok);
    setPreview(null);
  }
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <form
      ref={formRef}
      // action={...} 으로 넘기면 실패해도 폼이 비워져 고른 파일을 다시 골라야 한다. 성공했을 때만 직접 비운다.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-8 flex flex-wrap items-end gap-6 box-soft p-5">
      <input type="hidden" name="characterId" value={characterId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="cropX" value={cropX} />

      <label
        className={`flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-wash/70 transition-colors hover:bg-wash ${
          kind === "profile" ? "size-24" : "h-32 w-24"
        }`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className={`size-full ${kind === "profile" ? "object-cover" : "object-contain"}`} />
        ) : (
          <span className="text-xs text-muted">+ 이미지</span>
        )}
        <input
          type="file"
          name="image"
          required
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setPreview(f ? URL.createObjectURL(f) : null);
            setCropX(50);
          }}
        />
      </label>

      {kind === "standing" && preview && <StandingCrop src={preview} value={cropX} onChange={setCropX} />}

      <div className="flex min-w-[14rem] flex-1 flex-col gap-4">
        <div>
          <FieldLabel>종류</FieldLabel>
          <div className="seg mt-2 flex w-fit" role="radiogroup" aria-label="종류">
            {(["standing", "profile"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-md px-4 py-1.5 text-[13px] transition-colors ${
                  kind === k ? "bg-ink text-paper" : "hover:bg-wash"
                }`}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
          <FieldHint className="mt-1.5">
            {kind === "standing" ? "로그 화면 옆에 서는 전신 · 투명 PNG 권장 · 8MB" : "대화 옆 프로필 사진 · 2MB"}
          </FieldHint>
        </div>
        <label className="block">
          <FieldLabel>상태 키워드</FieldLabel>
          <input
            name="keyword"
            required
            maxLength={CHARACTER_IMAGE_KEYWORD_MAX}
            placeholder="예: 웃음, 화남, 전투"
            className="field mt-2"
          />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" variant="solid" disabled={pending}>
          {pending && <Spinner />}
          {pending ? "올리는 중…" : "추가"}
        </Button>
        <FormError>{state.error}</FormError>
      </div>
    </form>
  );
}

function ImageCard({ image }: { image: CharacterImage }) {
  const [keyword, setKeyword] = useState(image.keyword);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const [loaded, setLoaded] = useState(false);
  // 배포용: 스탠딩의 모바일 자르기 위치 조절
  const [adjusting, setAdjusting] = useState(false);
  const [cropX, setCropX] = useState(image.cropX);
  const url = characterImageUrl(image.id);

  function save() {
    const next = keyword.replace(/\s+/g, " ").trim();
    if (next === image.keyword) return setKeyword(image.keyword);
    start(async () => {
      const res = await renameCharacterImage(image.id, next);
      setError(res.error);
      if (res.error) setKeyword(image.keyword);
    });
  }

  return (
    <li className="w-28">
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-md bg-wash/60 ${
          image.kind === "profile" ? "size-28" : "h-40 w-28"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          // 이미 받아 둔 이미지는 hydrate 전에 load 가 끝나 onLoad 가 안 올 수 있어 complete 도 본다.
          ref={(el) => void (el?.complete && setLoaded(true))}
          src={image.kind === "profile" ? `${url}?s=256` : `${url}?w=480`}
          alt=""
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={`size-full ${image.kind === "profile" ? "object-cover" : "object-contain"}`}
        />
        {/* 막 올린 이미지는 서버가 줄인 사본을 처음 만드느라 늦게 뜬다 */}
        {!loaded && (
          <span className="absolute inset-0 flex items-center justify-center text-muted">
            <Spinner className="size-5" />
          </span>
        )}
      </div>
      <input
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
        maxLength={CHARACTER_IMAGE_KEYWORD_MAX}
        disabled={pending}
        aria-label="상태 키워드"
        className="mt-2 w-full border-b border-transparent bg-transparent py-0.5 text-center text-[13px] hover:border-line-soft focus:border-ink focus:outline-none"
      />
      {error && <p className="mt-1 text-center text-[11px] text-danger">{error}</p>}
      {image.kind === "standing" &&
        (adjusting ? (
          <div className="mt-2 flex flex-col items-center gap-2">
            <StandingCrop src={`${url}?w=480`} value={cropX} onChange={setCropX} disabled={pending} />
            <div className="flex gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setCropX(image.cropX);
                  setAdjusting(false);
                }}
                className="text-muted hover:text-ink"
              >
                취소
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await updateCharacterImageCrop(image.id, cropX);
                    setError(res.error);
                    if (!res.error) setAdjusting(false);
                  })
                }
                className="font-semibold text-ink"
              >
                저장
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdjusting(true)}
            className="mt-1 block w-full text-center text-[11px] text-muted hover:text-ink"
          >
            모바일 위치
          </button>
        ))}
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="mt-1 block w-full text-center text-[11px] text-muted hover:text-danger"
      >
        삭제
      </button>
      <ConfirmDialog
        open={confirming}
        title={`'${image.keyword}' ${KIND_LABEL[image.kind]} 이미지를 삭제할까요?`}
        message="이 이미지를 고른 글은 기본 이미지로 보이게 됩니다."
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const res = await deleteCharacterImage(image.id);
            setError(res.error);
            setConfirming(false);
          })
        }
      />
    </li>
  );
}
