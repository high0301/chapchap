// 푸시 알림 전용 서비스 워커 (오프라인 캐시는 하지 않는다)

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "새 글", body: event.data ? event.data.text() : "" };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/log";

  event.waitUntil(
    (async () => {
      // 이미 그 로그를 보고 있으면 알림을 띄우지 않는다.
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const watching = windows.some(
        (c) => c.focused && c.visibilityState === "visible" && new URL(c.url).pathname === url,
      );
      if (watching) return;
      await self.registration.showNotification(data.title || "새 글", {
        body: data.body || "",
        tag: data.tag,
        renotify: true,
        icon: "/icons/192",
        badge: "/icons/192",
        data: { url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/log";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of windows) {
        if (new URL(c.url).pathname === url && "focus" in c) return c.focus();
      }
      for (const c of windows) {
        if ("navigate" in c) {
          await c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
