"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/app/components/button";

/** 이 브라우저에서 마지막으로 확인한 버전. 이보다 바뀐 버전으로 들어오면 업데이트가 끝난 것으로 본다. */
const SEEN_KEY = "rp_version_seen";

/**
 * 배포용: 관리자가 업데이트를 적용한 뒤 처음 들어왔을 때 띄우는 완료 팝업.
 * 저절로 닫히지 않고, 확인 버튼으로 직접 닫아야 그 버전을 확인한 것으로 기억한다.
 * 이 브라우저에서 처음 보는 경우(새로 만든 사이트 등)에는 띄우지 않고 지금 버전만 기억해 둔다.
 */
export function UpdateDonePopup({ version }: { version: string }) {
  const [previous, setPrevious] = useState<string | null>(null);

  useEffect(() => {
    try {
      const seen = localStorage.getItem(SEEN_KEY);
      if (seen === null) localStorage.setItem(SEEN_KEY, version);
      else if (seen !== version) setPrevious(seen);
    } catch {}
  }, [version]);

  const close = () => {
    setPrevious(null);
    try {
      localStorage.setItem(SEEN_KEY, version);
    } catch {}
  };

  return (
    <Dialog open={previous !== null}>
      <DialogContent
        showCloseButton={false}
        // 바깥을 누르거나 Esc 로는 닫히지 않는다. 확인 버튼으로만 닫는다.
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        className="max-w-[min(400px,calc(100vw-32px))] text-left"
      >
        <DialogHeader className="text-left">
          <DialogTitle>업데이트가 완료되었습니다</DialogTitle>
          <DialogDescription>
            v{previous} 에서 v{version} 으로 업데이트되었습니다. 글·사진 등 데이터는 그대로 남아 있습니다.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="solid" size="md" onClick={close}>
            확인
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
