"use client";

import { useMemo, useState } from "react";
import { Button } from "@/app/components/button";
import { FieldLabel, FormError } from "@/app/components/field";
import { readMastodonFile } from "@/lib/mastodon-file";
import { mergeToots, tootsToRaw, type Toot } from "@/lib/mastodon-export";
import { BOARD_RAW_MAX } from "@/lib/types";

/**
 * 마스토돈 내보내기 파일에서 글에 담을 툿을 고르는 칸.
 * 파일에는 계정의 툿이 통째로 들어 있어서 기간·찾을 말로 추린다. 두 사람의 파일을 차례로 더하면 시간순으로 합친다.
 */
export function MastodonImport({
  toots,
  onChange,
  onImport,
  onCancel,
}: {
  toots: Toot[];
  onChange: (toots: Toot[]) => void;
  onImport: (raw: string) => void;
  onCancel: () => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [withRestricted, setWithRestricted] = useState(false);
  const [error, setError] = useState<string>();

  const accounts = useMemo(() => [...new Set(toots.map((t) => `@${t.acct}`))], [toots]);
  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return toots.filter((t) => (!from || t.day >= from) && (!to || t.day <= to) && (!q || t.text.toLowerCase().includes(q)));
  }, [toots, from, to, query]);
  const restricted = matched.filter((t) => t.restricted).length;
  const picked = useMemo(() => (withRestricted ? matched : matched.filter((t) => !t.restricted)), [matched, withRestricted]);
  const raw = useMemo(() => tootsToRaw(picked), [picked]);
  const tooLong = raw.length > BOARD_RAW_MAX;

  async function addFile(file: File | undefined) {
    if (!file) return;
    const r = await readMastodonFile(file);
    setError("error" in r ? r.error : undefined);
    if ("toots" in r) onChange(mergeToots(toots, r.toots));
  }

  return (
    <section className="mt-3 box-soft p-5" aria-label="마스토돈 내보내기 파일에서 고르기">
      <FieldLabel>마스토돈 툿 고르기</FieldLabel>
      <p className="mt-1 text-xs break-words text-muted">
        {accounts.join(", ")} · {toots[0].day} ~ {toots[toots.length - 1].day} · 모두 {toots.length.toLocaleString()}개
      </p>
      <p className="mt-1 text-xs text-muted">
        내보내기 파일에는 본인 툿만 들어 있습니다. 상대의 파일을 더하면 시간순으로 합칩니다.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <FieldLabel>시작일</FieldLabel>
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="field mt-1 tabular-nums" />
        </label>
        <label className="block">
          <FieldLabel>종료일</FieldLabel>
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="field mt-1 tabular-nums" />
        </label>
        <label className="block sm:col-span-2">
          <FieldLabel>찾을 말</FieldLabel>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // 글쓰기 폼이 저장되지 않게 한다
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="예: @상대아이디"
            className="field mt-1"
          />
        </label>
      </div>

      {restricted > 0 && (
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-ink-soft">
          <input type="checkbox" checked={withRestricted} onChange={(e) => setWithRestricted(e.target.checked)} className="accent-ink size-3.5" />
          팔로워 공개·개인 멘션 {restricted.toLocaleString()}개도 가져오기
        </label>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => onImport(raw)} disabled={picked.length === 0 || tooLong}>
          툿 {picked.length.toLocaleString()}개 가져오기
        </Button>
        <label className="cursor-pointer text-xs text-muted focus-within:text-ink hover:text-ink">
          파일 더하기
          <input
            type="file"
            accept=".zip,.json"
            className="sr-only"
            onChange={(e) => {
              void addFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button type="button" onClick={onCancel} className="text-xs text-muted hover:text-ink">
          취소
        </button>
      </div>
      {tooLong && (
        <FormError className="mt-2">
          {`${raw.length.toLocaleString()}자입니다. 한 글에 ${BOARD_RAW_MAX.toLocaleString()}자까지 담을 수 있으니 기간을 좁혀 주세요.`}
        </FormError>
      )}
      {error && <FormError className="mt-2">{error}</FormError>}
    </section>
  );
}
