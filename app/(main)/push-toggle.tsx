"use client";

import { useCallback, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/app/components/button";
import { StatusDot } from "@/app/components/status-dot";

type Status = "unsupported" | "loading" | "off" | "on" | "denied" | "unconfigured";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function api(method: "POST" | "PUT", body: unknown) {
  const res = await fetch("/api/push", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "실패");
}

export function PushToggle() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      return setStatus("unsupported");
    }
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    if (Notification.permission === "denied") return setStatus("denied");
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      // 서버 쪽 구독 정보가 지워졌을 수도 있으니 다시 등록해 둔다 (멱등).
      api("POST", sub.toJSON()).catch(() => {});
    }
    setStatus(sub ? "on" : "off");
  }, []);

  useEffect(() => {
    // 브라우저(서비스 워커·알림 권한)의 상태를 읽어 와 맞추는 effect 라 여기서 state 를 바꾸는 게 맞다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh().catch(() => setStatus("unsupported"));

    // 브라우저 설정에서 차단을 풀고 돌아오면 새로고침 없이 바로 반영한다.
    let perm: PermissionStatus | undefined;
    const recheck = () => void refresh().catch(() => {});
    navigator.permissions
      ?.query({ name: "notifications" })
      .then((p) => {
        perm = p;
        p.addEventListener("change", recheck);
      })
      .catch(() => {});
    const onVisible = () => document.visibilityState === "visible" && recheck();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      perm?.removeEventListener("change", recheck);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  async function toggle() {
    if (status === "denied") {
      setHelpOpen(true);
      return;
    }
    // 권한 요청은 클릭 직후에 바로 해야 한다. 앞에 await 가 끼면 Safari/Firefox 는
    // 사용자 동작이 아닌 것으로 보고 묻지도 않고 거절한다.
    const asking =
      status === "off" && Notification.permission !== "granted" ? Notification.requestPermission() : null;

    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await api("PUT", { endpoint: existing.endpoint }).catch(() => {});
        await existing.unsubscribe();
        setStatus("off");
        return;
      }
      const result = asking ? await asking : Notification.permission;
      if (result !== "granted") {
        if (result === "denied") {
          setStatus("denied");
          setHelpOpen(true);
        }
        return;
      }
      const { publicKey } = await (await fetch("/api/push")).json();
      if (!publicKey) return setStatus("unconfigured");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      await api("POST", sub.toJSON());
      setStatus("on");
    } catch (e) {
      console.error(e);
      alert("알림 설정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "unsupported" || status === "loading") return null;

  const label =
    status === "on" ? "Alarm On" : status === "denied" ? "Alarm Blocked" : status === "unconfigured" ? "Alarm N/A" : "Alarm Off";

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        disabled={busy || status === "unconfigured"}
        title={status === "denied" ? "브라우저에서 알림이 차단돼 있습니다. 눌러서 푸는 방법 보기" : "새 글 푸시 알림"}
        aria-label={label}
        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap transition-colors hover:bg-secondary disabled:opacity-60 ${status === "on" ? "text-ink" : "text-muted hover:text-ink"}`}
      >
        <StatusDot state={status === "on" ? "on" : status === "denied" ? "error" : "off"} />
        <span>{label}</span>
      </button>
      <BlockedHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}

/** 차단은 사이트가 풀 수 없어서, 브라우저에서 직접 푸는 방법을 알려 준다. (배포용: shadcn/ui Dialog) */
function BlockedHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-[min(400px,calc(100vw-32px))] text-left" showCloseButton={false}>
        <DialogHeader className="text-left">
          <DialogTitle>이 브라우저에서 알림이 차단돼 있습니다</DialogTitle>
          <DialogDescription>
            한 번 차단된 알림은 사이트에서 다시 물어볼 수 없어서, 브라우저에서 직접 허용해야 합니다.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2.5 text-[13px] leading-relaxed text-ink-soft">
          <li>
            <b className="text-ink">PC (Chrome · Edge · Whale)</b>
            <br />
            주소창 왼쪽 아이콘 → 사이트 설정(권한) → 알림을 &lsquo;허용&rsquo;
          </li>
          <li>
            <b className="text-ink">Android Chrome</b>
            <br />
            주소창 왼쪽 아이콘 → 권한 → 알림 허용. 그래도 안 되면 휴대폰 설정 → 앱 → Chrome → 알림 켜기
          </li>
          <li>
            <b className="text-ink">iPhone</b>
            <br />
            Safari 공유 버튼 → &lsquo;홈 화면에 추가&rsquo;로 설치한 앱에서만 됩니다. 설치한 앱에서 막혔다면 설정 → 알림 →
            해당 앱에서 허용
          </li>
        </ul>
        <p className="text-xs text-muted">허용으로 바꾸고 이 화면으로 돌아오면 버튼이 &lsquo;Alarm Off&rsquo; 로 바뀝니다. 한 번 눌러 켜 주세요.</p>
        <DialogFooter>
          <Button variant="subtle" size="md" onClick={onClose}>
            닫기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
