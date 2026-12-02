"use client";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "./button";

type Props = {
  open: boolean;
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * 위험한 동작 전에 한 번 더 묻는 모달. Esc / 취소로 닫힌다.
 * 배포용: shadcn/ui AlertDialog 를 쓴다. 기본 포커스는 실수로 누르지 않도록 '취소'.
 */
export function ConfirmDialog({ open, title, message, confirmLabel = "삭제", pending, onConfirm, onCancel }: Props) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialogContent size="sm" className="rounded-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {message ? (
            <AlertDialogDescription asChild>
              <div>{message}</div>
            </AlertDialogDescription>
          ) : (
            <AlertDialogDescription className="sr-only">{title}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="subtle" size="md" autoFocus onClick={onCancel} disabled={pending}>
            취소
          </Button>
          <Button variant="danger" size="md" onClick={onConfirm} disabled={pending}>
            {pending ? "처리 중…" : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
