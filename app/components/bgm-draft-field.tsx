"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileAudio, MonitorPlay } from "lucide-react";
import { Button } from "@/app/components/button";
import { FieldHint, FieldLabel } from "@/app/components/field";
import { BGM_YOUTUBE_NOTE } from "@/app/components/bgm-editor";
import {
  BGM_ACCEPT,
  BGM_DRAFT_MAX_TOTAL,
  BGM_MAX_BYTES,
  BGM_MAX_TRACKS,
  BGM_TITLE_MAX,
  parseYoutubeId,
  type BgmDraft,
} from "@/lib/bgm-shared";

const MB = 1024 * 1024;
let seq = 0;
const newKey = () => `bgm-${++seq}`;

/**
 * 새 로그 만들기 폼의 BGM 칸. 고른 곡은 아직 올리지 않고 목록으로만 들고 있다가,
 * 폼을 보낼 때 함께 붙어 로그를 만들면서 올라간다 (log-form.tsx, lib/bgm-draft.ts).
 * 만든 뒤에는 로그 수정 화면의 BGM 칸(BgmEditor)에서 고친다.
 * 이 칸은 폼 안에 있어서 <form> 을 다시 쓰지 않고, 버튼은 모두 type="button" 이다.
 */
export function BgmDraftField({ drafts, onChange }: { drafts: BgmDraft[]; onChange: (next: BgmDraft[]) => void }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  const youtubeId = parseYoutubeId(url);
  const total = drafts.reduce((n, d) => n + (d.kind === "file" ? d.file.size : 0), 0);

  function add(items: BgmDraft[]) {
    if (drafts.length + items.length > BGM_MAX_TRACKS) return setError(`BGM 은 ${BGM_MAX_TRACKS}곡까지 넣을 수 있습니다.`);
    setError(undefined);
    onChange([...drafts, ...items]);
  }

  function pickFiles(files: File[]) {
    const tooBig = files.filter((f) => f.size > BGM_MAX_BYTES);
    const ok = files.filter((f) => f.size > 0 && f.size <= BGM_MAX_BYTES);
    add(ok.map((file) => ({ key: newKey(), kind: "file", file, title: "" })));
    if (tooBig.length) setError(`${tooBig.map((f) => f.name).join(", ")}: 오디오는 한 곡에 ${BGM_MAX_BYTES / MB}MB 이하만 올릴 수 있습니다.`);
  }

  function addYoutube() {
    if (!youtubeId) return setError("유튜브 영상 주소를 확인하세요.");
    add([{ key: newKey(), kind: "youtube", youtubeId, title: title.replace(/\s+/g, " ").trim() }]);
    setUrl("");
    setTitle("");
  }

  // 폼 안의 입력칸에서 Enter 를 치면 로그가 만들어지므로, 대신 목록에 넣는다
  const enterAdds = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (url.trim()) addYoutube();
  };

  const update = (key: string, patch: Partial<Pick<BgmDraft, "title">>) =>
    onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const move = (i: number, delta: number) => {
    const next = [...drafts];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    onChange(next);
  };

  return (
    <div>
      <FieldLabel>BGM</FieldLabel>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        이 로그 방에서는 사이트 전체 BGM 대신 아래 곡들이 오른쪽 위 플레이어에서 재생되고, 벗어나면 전체 BGM 으로 돌아갑니다. 로그를 만들 때
        함께 올라가고, 나중에 Edit 에서 고칠 수 있습니다. 비워 두면 사이트 전체 BGM 이 나옵니다. {BGM_YOUTUBE_NOTE}
      </p>

      <div className="mt-5 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs text-ink">
            <FileAudio aria-hidden className="size-3.5" /> 파일 올리기
          </p>
          <input
            ref={fileRef}
            type="file"
            accept={BGM_ACCEPT}
            multiple
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) pickFiles(files);
            }}
          />
          <Button variant="outline" size="sm" className="mt-3" onClick={() => fileRef.current?.click()}>
            오디오 파일 고르기
          </Button>
          <FieldHint>
            MP3·M4A·OGG·WAV·FLAC, 한 곡에 {BGM_MAX_BYTES / MB}MB, 만들 때는 모두 합쳐 {BGM_DRAFT_MAX_TOTAL / MB}MB 까지. 여러 개를 한 번에
            고를 수 있습니다.
          </FieldHint>
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-xs text-ink">
            <MonitorPlay aria-hidden className="size-3.5" /> 유튜브 링크
          </p>
          <input
            className="field mt-3"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={enterAdds}
            placeholder="https://youtu.be/…"
            inputMode="url"
            aria-label="유튜브 영상 주소"
          />
          <input
            className="field mt-2"
            value={title}
            maxLength={BGM_TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={enterAdds}
            placeholder="제목 (비우면 재생할 때 유튜브 제목)"
            aria-label="유튜브 곡 제목"
          />
          <div className="mt-3 flex items-center gap-3">
            <Button variant="outline" size="sm" disabled={!url.trim()} onClick={addYoutube}>
              목록에 넣기
            </Button>
            {url.trim() && !youtubeId && <span className="text-[11px] text-danger">영상 주소를 알아볼 수 없습니다.</span>}
          </div>
        </div>
      </div>

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}

      {drafts.length > 0 && (
        <div className="mt-6">
          <p className="text-[11px] text-muted tabular-nums">
            재생 목록 {drafts.length}곡{total > 0 && ` · 파일 ${(total / MB).toFixed(1)}MB`}
            {total > BGM_DRAFT_MAX_TOTAL && <span className="ml-1 text-danger">(너무 큽니다)</span>}
          </p>
          <ol className="mt-2 border-t border-line-soft">
            {drafts.map((d, i) => (
              <li key={d.key} className="flex items-center gap-3 border-b border-line-soft py-2">
                <span className="w-5 shrink-0 text-right text-[11px] text-muted tabular-nums">{i + 1}</span>
                {d.kind === "youtube" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`https://i.ytimg.com/vi/${d.youtubeId}/default.jpg`} alt="" className="h-9 w-12 shrink-0 object-cover" />
                ) : (
                  <span className="flex h-9 w-12 shrink-0 items-center justify-center bg-wash text-muted">
                    <FileAudio aria-hidden className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <input
                    value={d.title}
                    maxLength={BGM_TITLE_MAX}
                    onChange={(e) => update(d.key, { title: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder={d.kind === "youtube" ? "유튜브 제목" : d.file.name.replace(/\.[^.]+$/, "")}
                    aria-label="제목"
                    className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
                  />
                  <p className="truncate text-[11px] text-muted">
                    {d.kind === "youtube" ? `YouTube · ${d.youtubeId}` : `파일 · ${d.file.name} · ${(d.file.size / MB).toFixed(1)}MB`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton label="위로" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp aria-hidden className="size-3.5" />
                  </IconButton>
                  <IconButton label="아래로" disabled={i === drafts.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown aria-hidden className="size-3.5" />
                  </IconButton>
                  <Button
                    size="sm"
                    variant="subtle"
                    className="ml-1 px-3"
                    onClick={() => onChange(drafts.filter((x) => x.key !== d.key))}
                  >
                    빼기
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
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
