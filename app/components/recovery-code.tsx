"use client";

import { useState } from "react";
import { Button, buttonClass } from "@/app/components/button";

/** 한 번만 보여 주는 코드 (복구 코드·재설정 코드). 복사 버튼을 함께 둔다. */
export function CodeBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <code className="rounded-md bg-wash px-4 py-2 font-mono text-base tracking-[0.12em] text-ink select-all">{code}</code>
      <Button
        size="md"
        onClick={async () => {
          await navigator.clipboard.writeText(code).catch(() => {});
          setCopied(true);
        }}
      >
        {copied ? "복사됨" : "복사"}
      </Button>
    </div>
  );
}

/** 가입·비밀번호 재설정이 끝나면 개인 복구 코드를 한 번 보여 주고 홈으로 보낸다. */
export function RecoveryCodeNotice({ code }: { code: string }) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm leading-relaxed text-ink">
        개인 복구 코드입니다. 비밀번호를 잊었을 때 이 코드로 재설정할 수 있습니다.
        <br />
        <strong>지금 한 번만 보여 드리니</strong> 휴대폰 메모나 사진으로 저장해 두세요.
      </p>
      <CodeBox code={code} />
      <p className="text-xs leading-relaxed text-muted">한 번 쓰면 새 코드로 바뀝니다. 잃어버리면 Settings → 개인 설정에서 새로 받을 수 있습니다.</p>
      {/* 로그인 쿠키가 막 심어졌으므로 서버에서 다시 그리도록 전체 이동한다 */}
      <a href="/home" className={buttonClass({ variant: "solid", className: "w-full" })}>
        저장했어요
      </a>
    </div>
  );
}
