"use client";

import { useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { deleteWorldPost } from "../actions";

export function DeletePostButton({ postId }: { postId: number }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();

  return (
    <>
      {error && <span className="text-danger">{error}</span>}
      <Button size="sm" variant="subtle" onClick={() => setConfirming(true)} disabled={pending}>
        삭제
      </Button>
      <ConfirmDialog
        open={confirming}
        title="이 글을 삭제할까요?"
        message="이미지·댓글·메모도 함께 삭제됩니다. 되돌릴 수 없습니다."
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            // 성공하면 목록으로 이동한다
            const r = await deleteWorldPost(postId);
            setConfirming(false);
            setError(r?.error);
          })
        }
      />
    </>
  );
}
