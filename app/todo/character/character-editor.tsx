"use client";

import { useState, useTransition } from "react";
import { Spinner } from "@/app/components/spinner";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint, FieldLabel, FormError } from "@/app/components/field";
import {
  TODO_GIFT_NAME_MAX,
  TODO_GIFTS_MAX,
  TODO_IMAGES_MAX,
  TODO_LINE_MAX_LENGTH,
  TODO_LINES_MAX,
  TODO_PARTICLES,
  TODO_SOUNDS,
  type TodoCharacterImage,
  type TodoCharacterLine,
  type TodoGift,
  type TodoParticle,
  type TodoSound,
} from "@/lib/types";
import { burstParticles, pointOf } from "@/lib/particles";
import { playPop } from "@/lib/sfx";
import {
  addTodoGift,
  addTodoLine,
  deleteTodoGift,
  deleteTodoImage,
  deleteTodoLine,
  saveTodoImage,
  setTodoParticle,
  setTodoSound,
  updateTodoLine,
} from "../actions";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

export function CharacterEditor({
  images,
  sound,
  particle,
  lines,
  partner,
}: {
  images: TodoCharacterImage[];
  sound: TodoSound;
  particle: TodoParticle;
  /** 내가 내 캐릭터에게 쓴 대사 */
  lines: TodoCharacterLine[];
  /** 같이 쓰는 상대와 내가 그 캐릭터에게 준비한 대사·100% 대사·선물. 상대가 없으면 null */
  partner: { name: string; lines: TodoCharacterLine[]; finishLines: TodoCharacterLine[]; gifts: TodoGift[] } | null;
}) {
  return (
    <div className="max-w-3xl">
      <Images images={images} />
      <Sound sound={sound} />
      <Particle particle={particle} />
      <Lines
        target="mine"
        title="내 캐릭터 대사"
        hint={
          partner
            ? `할 일을 하나 끝낼 때마다 내 캐릭터가 대사 하나를 뽑아서 말합니다. ${partner.name}님이 몰래 써 준 대사도 섞여 나오지만 여기에는 보이지 않아요.`
            : "할 일을 하나 끝낼 때마다 내 캐릭터가 이 중 하나를 뽑아서 말합니다."
        }
        lines={lines}
      />
      {partner && (
        <Lines
          target="partner"
          title={`${partner.name}의 캐릭터 대사`}
          hint={`${partner.name}님이 할 일을 끝낼 때 그 캐릭터가 뽑는 대사에 섞여 들어갑니다. ${partner.name}님은 이 목록을 볼 수 없어요.`}
          lines={partner.lines}
        />
      )}
      {partner && <Gifts name={partner.name} gifts={partner.gifts} />}
      {partner && (
        <Lines
          target="partner"
          finish
          title={`${partner.name}의 100% 대사`}
          hint={`${partner.name}님이 잠근 목록을 100% 해냈을 때, 선물과 함께 이 중 하나를 말합니다. ${partner.name}님은 이 목록을 볼 수 없어요. 비워 두면 기본 축하 대사를 씁니다.`}
          lines={partner.finishLines}
        />
      )}
    </div>
  );
}

const SOUND_OPTIONS: { key: TodoSound; label: string }[] = [
  { key: "none", label: "소리 없음" },
  { key: "random", label: "무작위" },
  ...TODO_SOUNDS,
];

/** 캐릭터를 누를 때 나는 소리. 고르면 바로 한 번 들려주고 저장한다. */
function Sound({ sound }: { sound: TodoSound }) {
  const [value, setValue] = useState(sound);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  function choose(next: TodoSound) {
    void playPop(next, { preview: true });
    if (next === value) return;
    const prev = value;
    setValue(next);
    start(async () => {
      const r = await setTodoSound(next);
      setError(r.error);
      if (r.error) setValue(prev);
    });
  }

  return (
    <section className="mt-14 border-t border-line pt-10">
      <FieldLabel>소리</FieldLabel>
      <FieldHint>
        캐릭터를 누를 때 나는 소리입니다. 누르면 미리 들려줍니다. 무작위는 아래 소리 중 하나가 매번 바뀌어 나옵니다.
      </FieldHint>
      <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="소리">
        {SOUND_OPTIONS.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={value === o.key}
            onClick={() => choose(o.key)}
            className={`rounded-md bg-wash px-3.5 py-1.5 text-[13px] transition-colors ${
              value === o.key ? "bg-ink text-paper" : "hover:bg-wash"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <FormError className="mt-2">{error}</FormError>
    </section>
  );
}

const PARTICLE_OPTIONS: { key: TodoParticle; label: string; src?: string; frames?: number; icon?: number }[] = [
  { key: "none", label: "없음" },
  { key: "random", label: "무작위" },
  ...TODO_PARTICLES,
];

/** 캐릭터를 누를 때 튀어나오는 도트 파티클. 고르면 그 버튼 자리에서 바로 한 번 보여 주고 저장한다. */
function Particle({ particle }: { particle: TodoParticle }) {
  const [value, setValue] = useState(particle);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  function choose(next: TodoParticle, e: React.MouseEvent<HTMLButtonElement>) {
    const { x, y } = pointOf(e);
    burstParticles(next, x, y, { preview: true });
    if (next === value) return;
    const prev = value;
    setValue(next);
    start(async () => {
      const r = await setTodoParticle(next);
      setError(r.error);
      if (r.error) setValue(prev);
    });
  }

  return (
    <section className="mt-14 border-t border-line pt-10">
      <FieldLabel>파티클</FieldLabel>
      <FieldHint>
        캐릭터를 누른 자리에서 튀어나오는 도트 그림입니다. 누르면 미리 보여 줍니다. 무작위는 아래 파티클 중 하나가 매번 바뀌어 나옵니다.
      </FieldHint>
      <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="파티클">
        {PARTICLE_OPTIONS.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={value === o.key}
            onClick={(e) => choose(o.key, e)}
            className={`flex items-center gap-1.5 rounded-md bg-wash px-3 py-1.5 text-[13px] transition-colors ${
              value === o.key ? "bg-ink text-paper" : "hover:bg-wash"
            }`}
          >
            {o.src && o.frames && (
              // 시트의 대표 칸 하나를 16px 그대로 보여 준다.
              <span
                aria-hidden
                className="size-4 shrink-0 bg-no-repeat [image-rendering:pixelated]"
                style={{
                  backgroundImage: `url(${o.src})`,
                  backgroundSize: `${o.frames * 16}px 16px`,
                  backgroundPosition: `${-(o.icon ?? 0) * 16}px 0`,
                }}
              />
            )}
            {o.label}
          </button>
        ))}
      </div>
      <FormError className="mt-2">{error}</FormError>
    </section>
  );
}

/** 파일을 고르면 바로 올린다. id 가 있으면 그 이미지를 바꾼다. */
function useUpload() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  function upload(file: File | undefined, id?: number) {
    if (!file) return;
    const form = new FormData();
    form.set("image", file);
    if (id) form.set("id", String(id));
    start(async () => setError((await saveTodoImage(form)).error));
  }
  return { pending, error, setError, upload };
}

function Images({ images }: { images: TodoCharacterImage[] }) {
  const { pending, error, upload } = useUpload();
  const full = images.length >= TODO_IMAGES_MAX;

  return (
    <section>
      <FieldLabel>
        이미지 <span className="tabular-nums">{images.length}</span>
      </FieldLabel>
      <FieldHint>투명 PNG 권장 · 8MB · {TODO_IMAGES_MAX}장까지</FieldHint>
      <ul className="mt-4 flex flex-wrap gap-4">
        {images.map((img) => (
          <ImageCard key={img.id} image={img} />
        ))}
        {!full && (
          <li>
            <label
              className={`flex h-40 w-28 cursor-pointer items-center justify-center rounded-lg bg-wash/70 text-xs text-muted transition-colors hover:bg-wash ${
                pending ? "pointer-events-none opacity-50" : ""
              }`}
            >
              {pending ? (
                <span className="flex items-center gap-1.5">
                  <Spinner />
                  올리는 중…
                </span>
              ) : (
                "+ 이미지"
              )}
              <input
                type="file"
                accept={ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </li>
        )}
      </ul>
      <FormError className="mt-3">{error}</FormError>
    </section>
  );
}

function ImageCard({ image }: { image: TodoCharacterImage }) {
  const { pending, error, setError, upload } = useUpload();
  const [confirming, setConfirming] = useState(false);
  const [deleting, startDelete] = useTransition();

  return (
    <li className="w-28">
      <div className={`flex h-40 w-28 items-end justify-center rounded-lg bg-wash/60 ${pending ? "opacity-50" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image.url} alt="" loading="lazy" className="size-full object-contain" />
      </div>
      <div className="mt-2 flex justify-center gap-3 text-[11px] text-muted">
        <label className={`cursor-pointer hover:text-ink ${pending ? "pointer-events-none" : ""}`}>
          {pending ? (
            <span className="flex items-center gap-1">
              <Spinner className="size-3" />
              바꾸는 중…
            </span>
          ) : (
            "바꾸기"
          )}
          <input
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => {
              upload(e.target.files?.[0], image.id);
              e.target.value = "";
            }}
          />
        </label>
        <button type="button" onClick={() => setConfirming(true)} className="hover:text-danger">
          삭제
        </button>
      </div>
      {error && <p className="mt-1 text-center text-[11px] text-danger">{error}</p>}
      <ConfirmDialog
        open={confirming}
        title="이 이미지를 삭제할까요?"
        pending={deleting}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          startDelete(async () => {
            setError((await deleteTodoImage(image.id)).error);
            setConfirming(false);
          })
        }
      />
    </li>
  );
}

/**
 * 내가 쓴 대사 목록 (내 캐릭터용 / 상대 캐릭터용). 남이 쓴 대사는 보이지 않는다.
 * 대사가 하나도 없는 캐릭터는 기본 대사를 쓴다.
 */
function Lines({
  target,
  finish = false,
  title,
  hint,
  lines,
}: {
  target: "mine" | "partner";
  /** 100% 한정 대사 */
  finish?: boolean;
  title: string;
  hint: string;
  lines: TodoCharacterLine[];
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const full = lines.length >= TODO_LINES_MAX;

  function add() {
    if (!value.trim()) return;
    start(async () => {
      const r = await addTodoLine(target, value, finish);
      setError(r.error);
      if (!r.error) setValue("");
    });
  }

  return (
    <section className="mt-14 border-t border-line pt-10">
      <FieldLabel>
        {title} <span className="tabular-nums">{lines.length}</span>
      </FieldLabel>
      <FieldHint>{hint}</FieldHint>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="mt-5 flex items-center gap-3"
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={TODO_LINE_MAX_LENGTH}
          disabled={full}
          placeholder={full ? `대사는 ${TODO_LINES_MAX}개까지 등록할 수 있습니다` : "예: 오늘도 잘했어!"}
          aria-label="새 대사"
          className="field min-w-0 flex-1"
        />
        <Button type="submit" variant="solid" size="md" disabled={pending || full || !value.trim()}>
          추가
        </Button>
      </form>
      <FormError className="mt-2">{error}</FormError>

      <ul className="mt-4 flex flex-col gap-0.5">
        {lines.map((l) => (
          // 저장 후 서버 값이 바뀌면 칸을 새 값으로 다시 시작한다.
          <LineRow key={`${l.id}:${l.body}`} line={l} />
        ))}
        {lines.length === 0 && <li className="py-6 text-center text-xs text-muted">아직 대사가 없습니다.</li>}
      </ul>
    </section>
  );
}

function LineRow({ line }: { line: TodoCharacterLine }) {
  const [value, setValue] = useState(line.body);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function save() {
    const next = value.replace(/\s+/g, " ").trim();
    if (next === line.body) return setValue(line.body);
    start(async () => {
      const r = await updateTodoLine(line.id, next);
      setError(r.error);
      if (r.error) setValue(line.body);
    });
  }

  return (
    <li className="group -mx-3 rounded-lg px-3 transition-colors hover:bg-wash">
      <div className="flex items-center gap-3">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
          maxLength={TODO_LINE_MAX_LENGTH}
          disabled={pending}
          aria-label="대사"
          className="min-w-0 flex-1 bg-transparent py-3 text-[14px] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => start(async () => setError((await deleteTodoLine(line.id)).error))}
          disabled={pending}
          aria-label="대사 삭제"
          className="shrink-0 px-1 text-[15px] leading-none text-muted hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          ×
        </button>
      </div>
      {error && <p className="pb-2 text-[11px] text-danger">{error}</p>}
    </li>
  );
}

/**
 * 상대 캐릭터에게 준비해 두는 선물. 상대가 잠근 목록을 100% 해내면 이 중 하나를 받는다.
 * 상대는 받기 전까지 볼 수 없다. 이미지는 50x50 으로 보인다(정사각으로 잘라 저장).
 */
function Gifts({ name, gifts }: { name: string; gifts: TodoGift[] }) {
  const [giftName, setGiftName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const full = gifts.length >= TODO_GIFTS_MAX;

  function pick(f: File | undefined) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f ?? null);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  function add() {
    if (!file || !giftName.trim()) return;
    const form = new FormData();
    form.set("image", file);
    form.set("name", giftName);
    start(async () => {
      const r = await addTodoGift(form);
      setError(r.error);
      if (!r.error) {
        setGiftName("");
        pick(undefined);
      }
    });
  }

  return (
    <section className="mt-14 border-t border-line pt-10">
      <FieldLabel>
        {name}에게 줄 선물 <span className="tabular-nums">{gifts.length}</span>
      </FieldLabel>
      <FieldHint>
        {name}님이 목록을 잠그고 100% 를 해내면 이 중 하나를 무작위로 받습니다. {name}님은 받기 전까지 볼 수 없어요. 이미지는
        50x50 으로 보입니다 · 2MB
      </FieldHint>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="mt-5 flex items-center gap-3"
      >
        <label
          className={`flex size-[50px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-wash/70 text-[11px] text-muted hover:bg-wash ${
            full ? "pointer-events-none opacity-40" : ""
          }`}
          title="선물 이미지"
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-full object-cover" />
          ) : (
            "+"
          )}
          <input
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={full}
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <input
          value={giftName}
          onChange={(e) => setGiftName(e.target.value)}
          maxLength={TODO_GIFT_NAME_MAX}
          disabled={full}
          placeholder={full ? `선물은 ${TODO_GIFTS_MAX}개까지 준비할 수 있습니다` : "선물 이름 (예: 딸기 케이크)"}
          aria-label="선물 이름"
          className="field min-w-0 flex-1"
        />
        <Button type="submit" variant="solid" size="md" disabled={pending || full || !file || !giftName.trim()}>
          {pending && <Spinner />}
          추가
        </Button>
      </form>
      <FormError className="mt-2">{error}</FormError>

      <ul className="mt-4 flex flex-col gap-0.5">
        {gifts.map((g) => (
          <GiftRow key={g.id} gift={g} />
        ))}
        {gifts.length === 0 && <li className="py-6 text-center text-xs text-muted">아직 준비한 선물이 없습니다.</li>}
      </ul>
    </section>
  );
}

function GiftRow({ gift }: { gift: TodoGift }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <li className="group flex items-center gap-3 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={gift.imageUrl} alt="" width={50} height={50} className="size-[50px] shrink-0 rounded-md object-cover shadow-sm" />
      <span className="min-w-0 flex-1 truncate text-[14px]">{gift.name}</span>
      {error && <span className="text-[11px] text-danger">{error}</span>}
      <button
        type="button"
        onClick={() => start(async () => setError((await deleteTodoGift(gift.id)).error))}
        disabled={pending}
        aria-label="선물 삭제"
        className="shrink-0 px-1 text-[15px] leading-none text-muted hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      >
        ×
      </button>
    </li>
  );
}
