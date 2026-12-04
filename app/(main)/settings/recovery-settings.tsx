"use client";

import { useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { CodeBox } from "@/app/components/recovery-code";
import { ResetCodeIssuer, type ResetTarget } from "@/app/components/reset-code-issuer";
import { renewMyRecoveryCode } from "@/app/recovery-actions";

/** 개인 설정: 내 복구 코드 새로 받기 + 다른 회원의 재설정 코드 만들기 */
export function RecoverySettings({ hasCode, others }: { hasCode: boolean; others: ResetTarget[] }) {
  const [code, setCode] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  function renew() {
    start(async () => {
      setCode((await renewMyRecoveryCode()).code);
      setConfirming(false);
    });
  }

  return (
    <>
      <section className="mb-14 max-w-4xl border-t border-line pt-10">
        <h2 className="label-caps text-[13px] text-muted">Recovery Code</h2>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          비밀번호를 잊었을 때 로그인 화면 → 비밀번호 재설정에서 쓰는 내 복구 코드입니다.{" "}
          {hasCode ? "이미 받은 코드가 있습니다." : "아직 받은 코드가 없습니다. 지금 받아 두세요."} 새로 받으면 예전 코드는 쓸 수
          없습니다.
        </p>
        {code ? (
          <div className="mt-6 flex max-w-md flex-col gap-3">
            <CodeBox code={code} />
            <p className="text-xs text-muted">지금 한 번만 보여 드립니다. 휴대폰 메모나 사진으로 저장해 두세요.</p>
          </div>
        ) : (
          <Button
            type="button"
            size="md"
            disabled={pending}
            onClick={() => (hasCode ? setConfirming(true) : renew())}
            className="mt-6 px-4"
          >
            새 복구 코드 받기
          </Button>
        )}
        <ConfirmDialog
          open={confirming}
          title="복구 코드를 새로 받을까요?"
          message="예전 복구 코드는 더 이상 쓸 수 없습니다."
          confirmLabel="새로 받기"
          pending={pending}
          onCancel={() => setConfirming(false)}
          onConfirm={renew}
        />
      </section>
      {others.length > 0 && (
        <section className="mb-14 max-w-4xl border-t border-line pt-10">
          <h2 className="label-caps text-[13px] text-muted">Reset Other Member</h2>
          <p className="mt-2 mb-6 text-xs leading-relaxed text-muted">
            다른 회원이 비밀번호와 복구 코드를 모두 잊었을 때, 1회용 재설정 코드를 만들어 전해 줄 수 있습니다.
          </p>
          <div className="max-w-md">
            <ResetCodeIssuer users={others} />
          </div>
        </section>
      )}
    </>
  );
}
