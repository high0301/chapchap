"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, FileAudio, MonitorPlay } from "lucide-react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint, FieldLabel } from "@/app/components/field";
import { BGM_ACCEPT, BGM_MAX_BYTES, BGM_TITLE_MAX, parseYoutubeId, type BgmScope, type BgmTrack } from "@/lib/bgm-shared";
import { addYoutubeBgm, removeBgm, renameBgm, reorderBgm, uploadBgm } from "@/app/(main)/bgm-actions";

/**
 * BGM 재생 목록 편집 (파일 올리기 · 유튜브 링크 · 제목 · 순서 · 지우기).
 * Settings(사이트 전체), 로그 수정 화면(로그 BGM), 캐릭터 수정 화면(캐릭터 BGM)이 같이 쓴다. 권한은 서버 액션이 본다.
 */
export function BgmEditor({ scope, tracks, emptyText }: { scope: BgmScope; tracks: BgmTrack[]; emptyText: string }) {
  return (
    <>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        <UploadForm scope={scope} />
        <YoutubeForm scope={scope} />
      </div>

      <div className="mt-10">
        <FieldLabel>
          재생 목록 <span className="tabular-nums">{tracks.length}</span>
        </FieldLabel>
        {tracks.length === 0 ? (
          <p className="mt-3 text-xs text-muted">{emptyText}</p>
        ) : (
          <ol className="mt-2 border-t border-line-soft">
            {tracks.map((t, i) => (
              <TrackRow key={t.id} scope={scope} track={t} index={i} ids={tracks.map((x) => x.id)} />
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

/** 유튜브 곡 안내 (어디서 등록하든 같은 문구) */
export const BGM_YOUTUBE_NOTE =
  "유튜브 영상은 유튜브 공식 플레이어(개인정보 보호 모드)로 영상과 함께 나오고, 영상이 보이는 동안에만 재생됩니다. 퍼가기가 막힌 영상은 재생되지 않으니 건너뜁니다. 올리는 오디오는 직접 쓸 권리가 있는 것만 올려 주세요.";

function UploadForm({ scope }: { scope: BgmScope }) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function upload(file: File) {
    if (file.size > BGM_MAX_BYTES) return setError(`오디오는 ${BGM_MAX_BYTES / 1024 / 1024}MB 이하만 올릴 수 있습니다.`);
    start(async () => {
      setError(undefined);
      const form = new FormData();
      form.set("audio", file);
      form.set("title", title);
      const r = await uploadBgm(scope, form);
      if (r.error) return setError(r.error);
      setTitle("");
    });
  }

  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs text-ink">
        <FileAudio aria-hidden className="size-3.5" /> 파일 올리기
      </p>
      <label className="mt-3 block">
        <FieldLabel>제목 (선택)</FieldLabel>
        <input
          className="field"
          value={title}
          maxLength={BGM_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="비우면 파일 이름"
        />
      </label>
      <input
        ref={input}
        type="file"
        accept={BGM_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <Button size="md" className="mt-4" disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "올리는 중…" : "오디오 파일 고르기"}
      </Button>
      <FieldHint>MP3·M4A·OGG·WAV·FLAC, {BGM_MAX_BYTES / 1024 / 1024}MB 까지</FieldHint>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}

function YoutubeForm({ scope }: { scope: BgmScope }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const id = parseYoutubeId(url);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!id) return setError("유튜브 영상 주소를 확인하세요.");
        start(async () => {
          setError(undefined);
          const r = await addYoutubeBgm(scope, { url, title });
          if (r.error) return setError(r.error);
          setUrl("");
          setTitle("");
        });
      }}
    >
      <p className="flex items-center gap-1.5 text-xs text-ink">
        <MonitorPlay aria-hidden className="size-3.5" /> 유튜브 링크
      </p>
      <label className="mt-3 block">
        <FieldLabel>영상 주소</FieldLabel>
        <input
          className="field"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://youtu.be/…"
          inputMode="url"
          required
        />
      </label>
      <label className="mt-3 block">
        <FieldLabel>제목 (선택)</FieldLabel>
        <input
          className="field"
          value={title}
          maxLength={BGM_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="비우면 재생할 때 유튜브 제목"
        />
      </label>
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" size="md" disabled={pending || !url.trim()}>
          {pending ? "넣는 중…" : "목록에 넣기"}
        </Button>
        {url.trim() && !id && <span className="text-[11px] text-danger">영상 주소를 알아볼 수 없습니다.</span>}
      </div>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </form>
  );
}

function TrackRow({ scope, track, index, ids }: { scope: BgmScope; track: BgmTrack; index: number; ids: number[] }) {
  const [title, setTitle] = useState(track.title);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  // 다른 사람이 바꾼 제목이 새로 들어오면 따라간다
  const [seen, setSeen] = useState(track.title);
  if (seen !== track.title) {
    setSeen(track.title);
    setTitle(track.title);
  }

  function run(task: () => Promise<{ error?: string }>) {
    start(async () => {
      setError(undefined);
      const r = await task();
      if (r.error) setError(r.error);
    });
  }

  function move(delta: number) {
    const next = [...ids];
    const j = index + delta;
    [next[index], next[j]] = [next[j], next[index]];
    run(() => reorderBgm(scope, next));
  }

  const saveTitle = () => {
    if (title.trim() !== track.title) run(() => renameBgm(scope, track.id, title));
  };

  return (
    <li className="flex items-center gap-3 border-b border-line-soft py-2.5">
      <span className="w-5 shrink-0 text-right text-[11px] text-muted tabular-nums">{index + 1}</span>
      {track.kind === "youtube" ? (
        // 유튜브 썸네일 (영상 주소로 가는 링크)
        <a
          href={`https://www.youtube.com/watch?v=${track.youtubeId}`}
          target="_blank"
          rel="noopener noreferrer"
          title="유튜브에서 보기"
          className="shrink-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://i.ytimg.com/vi/${track.youtubeId}/default.jpg`} alt="" className="h-9 w-12 object-cover" />
        </a>
      ) : (
        <span className="flex h-9 w-12 shrink-0 items-center justify-center bg-wash text-muted">
          <FileAudio aria-hidden className="size-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <input
          value={title}
          maxLength={BGM_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
          }}
          placeholder={track.kind === "youtube" ? "유튜브 제목" : "제목 없음"}
          aria-label="제목"
          className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
        />
        <p className="text-[11px] text-muted">
          {track.kind === "youtube" ? `YouTube · ${track.youtubeId}` : "파일"}
          {error && <span className="ml-2 text-danger">{error}</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <IconButton label="위로" disabled={pending || index === 0} onClick={() => move(-1)}>
          <ArrowUp aria-hidden className="size-3.5" />
        </IconButton>
        <IconButton label="아래로" disabled={pending || index === ids.length - 1} onClick={() => move(1)}>
          <ArrowDown aria-hidden className="size-3.5" />
        </IconButton>
        <Button size="sm" variant="subtle" className="ml-1 px-3" disabled={pending} onClick={() => setConfirming(true)}>
          지우기
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title="이 곡을 목록에서 지울까요?"
        message={track.kind === "file" ? "올린 오디오 파일도 함께 지워집니다." : undefined}
        confirmLabel="지우기"
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await removeBgm(scope, track.id);
            if (r.error) setError(r.error);
            setConfirming(false);
          })
        }
      />
    </li>
  );
}

function IconButton({
  label,
  children,
  ...props
}: { label: string; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-8 items-center justify-center text-muted transition-colors hover:text-ink disabled:opacity-30"
      {...props}
    >
      {children}
    </button>
  );
}
