"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Avatar } from "@/app/components/avatar";
import { Spinner } from "@/app/components/spinner";
import { Button, ButtonLink } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint, FieldLabel, FormError, TextField } from "@/app/components/field";
import { PROFILE_LIMITS, type CharacterProfile, type CharacterRef } from "@/lib/types";
import { deleteCharacter, saveCharacter, type CharacterFormState } from "./actions";

// ---------- 목록 ----------

export function CharacterRow({ character }: { character: CharacterRef & { used: boolean } }) {
  const [deleting, startDelete] = useTransition();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex items-center gap-5 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-3">
      <Avatar character={character} size={48} />
      <span className="flex-1 truncate text-[15px]">{character.name}</span>
      {error && <span className="text-sm text-danger">{error}</span>}
      <ButtonLink href={`/characters/${character.id}/edit`} size="sm">
        수정
      </ButtonLink>
      <button
        type="button"
        disabled={deleting}
        className="text-xs text-muted hover:text-danger"
        onClick={() => setConfirming(true)}
      >
        삭제
      </button>
      <ConfirmDialog
        open={confirming}
        title={`'${character.name}' 캐릭터를 삭제할까요?`}
        message={
          character.used
            ? "이 캐릭터로 쓴 글은 로그에 그대로 남지만, 앞으로 이 캐릭터로는 글을 쓸 수 없습니다."
            : "삭제한 캐릭터는 되돌릴 수 없습니다."
        }
        pending={deleting}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          startDelete(async () => {
            const res = await deleteCharacter(character.id);
            setError(res.error);
            setConfirming(false);
          })
        }
      />
    </li>
  );
}

// ---------- 등록 / 수정 ----------

function ImageField({
  label,
  name,
  hint,
  current,
  shape,
}: {
  label: string;
  name: "avatar" | "portrait";
  hint: string;
  current: string | null;
  shape: "square" | "tall";
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  // 큰 이미지는 미리보기를 그리기까지(디코딩) 시간이 걸리고, 등록 중에도 이 칸은 그대로라 멈춘 것처럼 보인다.
  const [decoding, setDecoding] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const shown = preview ?? (remove ? null : current);

  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <label
        className={`relative mt-2 flex cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-wash/70 transition-colors hover:bg-wash ${
          shape === "square" ? "size-28" : "h-64 w-44"
        }`}
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown.startsWith("/api/") ? `${shown}&${name === "avatar" ? "s=256" : "w=480"}` : shown}
            alt=""
            onLoad={() => setDecoding(false)}
            onError={() => setDecoding(false)}
            className={`size-full ${shape === "square" ? "object-cover" : "object-contain"}`}
          />
        ) : (
          <span className="text-xs text-muted">+ 이미지</span>
        )}
        {(decoding || (pending && preview)) && (
          <span className="absolute inset-0 flex items-center justify-center bg-paper/60">
            <Spinner className="size-5" />
          </span>
        )}
        <input
          type="file"
          name={name}
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setPreview(f ? URL.createObjectURL(f) : null);
            setDecoding(!!f);
            if (f) setRemove(false);
          }}
        />
      </label>
      <FieldHint className="mt-1.5">{hint}</FieldHint>
      {current && !preview && (
        <label className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
          <input
            type="checkbox"
            name={name === "avatar" ? "removeAvatar" : "removePortrait"}
            checked={remove}
            onChange={(e) => setRemove(e.target.checked)}
          />
          이미지 지우기
        </label>
      )}
    </div>
  );
}

function ProfileField({
  name,
  label,
  defaultValue,
  required,
  placeholder,
  hint,
}: {
  name: "name" | "shortName" | "age" | "gender" | "height";
  label: string;
  defaultValue?: string | null;
  required?: boolean;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <TextField
      label={label}
      hint={hint}
      name={name}
      maxLength={PROFILE_LIMITS[name]}
      defaultValue={defaultValue ?? ""}
      required={required}
      placeholder={placeholder}
    />
  );
}

function AreaField({
  name,
  label,
  defaultValue,
  rows,
}: {
  name: "appearance" | "description";
  label: string;
  defaultValue?: string | null;
  rows: number;
}) {
  return (
    <label className="block">
      <FieldLabel>{label}</FieldLabel>
      <textarea
        name={name}
        rows={rows}
        maxLength={PROFILE_LIMITS[name]}
        defaultValue={defaultValue ?? ""}
        className="thin-scroll mt-2 block w-full resize-y rounded-md border border-input bg-transparent px-3 py-2.5 text-[15px] leading-[1.8]"
      />
    </label>
  );
}

export function CharacterEditor({
  character,
  slot,
  keep,
  space,
  cancelHref,
}: {
  character?: CharacterProfile;
  slot?: "l" | "r";
  keep?: string;
  /** 배포용: 돌아갈 프로필 게시판 */
  space?: string;
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState<CharacterFormState, FormData>(saveCharacter, {});

  return (
    <form action={action} className="grid max-w-4xl gap-12 md:grid-cols-[auto_1fr]">
      {character && <input type="hidden" name="id" value={character.id} />}
      {slot && <input type="hidden" name="slot" value={slot} />}
      {slot && space && <input type="hidden" name="space" value={space} />}
      {keep && <input type="hidden" name="keep" value={keep} />}

      <div className="flex gap-6 md:flex-col">
        <ImageField
          label="Full body"
          name="portrait"
          shape="tall"
          current={character?.portraitUrl ?? null}
          hint="프로필 화면에 노출시킬 이미지 · 투명 PNG 권장 · 8MB"
        />
        <ImageField
          label="Profile"
          name="avatar"
          shape="square"
          current={character?.avatarUrl ?? null}
          hint="대화창 프로필 · 2MB"
        />
      </div>

      <div className="flex flex-col gap-8">
        <div className="grid gap-6 sm:grid-cols-2">
          <ProfileField name="name" label="이름" defaultValue={character?.name} required />
          <ProfileField
            name="shortName"
            label="노출되는 이름"
            defaultValue={character?.shortName}
            hint="로그에서 보이는 이름 · 비워 두면 이름 그대로"
          />
        </div>
        <div className="grid grid-cols-3 gap-6">
          <ProfileField name="age" label="나이" defaultValue={character?.age} />
          <ProfileField name="gender" label="성별" defaultValue={character?.gender} />
          <ProfileField name="height" label="키" defaultValue={character?.height} placeholder="예: 178cm" />
        </div>
        <AreaField name="appearance" label="외관" rows={4} defaultValue={character?.appearance} />
        <AreaField name="description" label="자유 서술" rows={10} defaultValue={character?.description} />

        <div className="flex items-center gap-3">
          <Button type="submit" variant="solid" disabled={pending}>
            {pending && <Spinner />}
            {pending ? "저장 중…" : character ? "저장" : "등록"}
          </Button>
          <ButtonLink href={cancelHref} variant="subtle">
            취소
          </ButtonLink>
          <FormError>{state.error}</FormError>
        </div>
      </div>
    </form>
  );
}
