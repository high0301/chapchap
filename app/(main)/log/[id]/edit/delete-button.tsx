"use client";

import { useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FormError } from "@/app/components/field";
import { deleteLog } from "../../actions";

export function DeleteLogButton({ logId }: { logId: number }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex items-center gap-4">
      <Button variant="danger" disabled={pending} onClick={() => setConfirming(true)}>
        로그 삭제
      </Button>
      <FormError>{error}</FormError>
      <ConfirmDialog
        open={confirming}
        title="이 로그를 삭제할까요?"
        message="로그와 모든 글이 삭제됩니다. 되돌릴 수 없습니다."
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const res = await deleteLog(logId);
            setError(res?.error);
            setConfirming(false);
          })
        }
      />
    </div>
  );
}
