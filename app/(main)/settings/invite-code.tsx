"use client";

import { useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { Input } from "@/components/ui/input";
import { renewInviteCode, setInviteCode } from "./invite-actions";

/** 함께 쓸 사람에게 알려 줄 초대 코드. 가입과 비밀번호 재설정에 쓴다. */
export function InviteCode({ code, fromEnv }: { code: string; fromEnv: boolean }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  // 직접 정하기: 고치는 중인 값 (null 이면 보기 모드)
  const [draft, setDraft] = useState<string | null>(null);

  function saveDraft() {
    if (draft === null) return;
    start(async () => {
      const r = await setInviteCode(draft);
      setError(r.error);
      if (!r.error) setDraft(null);
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("복사하지 못했습니다. 코드를 직접 선택해 복사하세요.");
    }
  }

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Invite Code</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        함께 쓸 사람에게 이 코드와 사이트 주소를 알려 주면 Sign up 에서 가입할 수 있습니다. 비밀번호를 잊었을 때 재설정에도
        이 코드를 씁니다. 코드가 새어 나갔다면 새로 만드세요. 예전 코드는 바로 쓸 수 없게 됩니다.
      </p>
      {draft === null ? (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <code className="rounded-md bg-wash px-4 py-2 font-mono text-base tracking-[0.12em] text-ink select-all">
            {code}
          </code>
          <Button size="md" onClick={copy}>
            {copied ? "복사됨" : "복사"}
          </Button>
          {!fromEnv && (
            <>
              <Button
                size="md"
                variant="subtle"
                disabled={pending}
                onClick={() => {
                  setError(undefined);
                  setDraft(code);
                }}
              >
                직접 정하기
              </Button>
              <Button size="md" variant="subtle" disabled={pending} onClick={() => setConfirming(true)}>
                새 코드 만들기
              </Button>
            </>
          )}
        </div>
      ) : (
        <form
          className="mt-6 flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveDraft();
          }}
        >
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            aria-label="새 초대 코드"
            className="w-64 font-mono tracking-[0.08em]"
          />
          <Button type="submit" size="md" variant="solid" disabled={pending}>
            {pending ? "저장 중…" : "저장"}
          </Button>
          <Button
            size="md"
            variant="subtle"
            disabled={pending}
            onClick={() => {
              setDraft(null);
              setError(undefined);
            }}
          >
            취소
          </Button>
          <p className="basis-full text-xs text-muted">영문·숫자·- 로 8~40자. 대소문자는 가리지 않습니다. 저장하면 예전 코드는 바로 쓸 수 없게 됩니다.</p>
        </form>
      )}
      {fromEnv && <p className="mt-3 text-xs text-muted">SIGNUP_CODE 환경변수로 정한 코드입니다.</p>}
      {error && <p className="mt-3 text-xs text-danger">{error}</p>}
      <ConfirmDialog
        open={confirming}
        title="초대 코드를 새로 만들까요?"
        message="지금 코드로는 더 이상 가입하거나 비밀번호를 재설정할 수 없습니다."
        confirmLabel="새로 만들기"
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await renewInviteCode();
            setError(r.error);
            setConfirming(false);
          })
        }
      />
    </section>
  );
}
