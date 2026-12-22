"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 올린 HTML 을 앱 화면 안에 그린다. HTML 안의 <style>·인라인 style 은 그대로 먹고, 앱의 CSS 와는 섞이지 않는다.
 * sandbox 에 allow-scripts 를 주지 않아 HTML 안의 스크립트·폼은 돌지 않는다.
 * allow-same-origin 은 바깥(이 컴포넌트)에서 내용 높이를 재고 링크 누르기를 받기 위해서다. 스크립트가 없으니 안의 내용이 앱을 건드릴 수는 없다.
 * iframe 높이를 내용에 맞춰 늘려서, 안쪽 스크롤 없이 페이지와 함께 내려가며 읽는다.
 */
export function HtmlFrame({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = frame.current!;
    let width = 0;
    const measure = () => {
      const doc = el.contentDocument;
      if (!doc?.documentElement) return;
      // 높이를 잠깐 0 으로 줄여야 내용이 줄었을 때(화면이 넓어졌을 때)도 제 높이가 나온다.
      // 바깥 상자는 지금 높이를 그대로 붙들고 있어서 페이지 스크롤은 튀지 않는다.
      el.style.height = "0px";
      const h = doc.documentElement.scrollHeight;
      el.style.height = `${h}px`;
      setHeight(h);
    };
    // 링크는 새 탭으로 열고, 문서 안 #자리 링크는 페이지를 그 자리로 내린다.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a) return;
      e.preventDefault();
      const href = a.getAttribute("href")!;
      if (href.startsWith("#")) {
        const id = decodeURIComponent(href.slice(1));
        const to = id ? el.contentDocument?.getElementById(id) : el.contentDocument?.body;
        if (!to) return;
        const main = el.closest("main");
        const top = to.getBoundingClientRect().top + el.getBoundingClientRect().top;
        main?.scrollBy({ top: top - (main.getBoundingClientRect().top + 16), behavior: "smooth" });
        return;
      }
      const url = (a as HTMLAnchorElement).href;
      if (/^(https?|mailto):/i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
    };
    const onLoad = () => {
      measure();
      const doc = el.contentDocument;
      doc?.addEventListener("click", onClick);
      // 웹 글꼴이 늦게 들어오면 줄바꿈이 바뀌므로 다시 잰다
      doc?.fonts?.ready.then(measure, () => {});
    };
    // 폭이 바뀌면 줄바꿈이 바뀌므로 다시 잰다
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (w === width) return;
      width = w;
      measure();
    });
    ro.observe(el.parentElement!);
    el.addEventListener("load", onLoad);
    if (el.contentDocument?.readyState === "complete") onLoad();
    return () => {
      ro.disconnect();
      el.removeEventListener("load", onLoad);
      el.contentDocument?.removeEventListener("click", onClick);
    };
  }, [html]);

  return (
    <div style={{ height }} className="overflow-hidden rounded-lg bg-white">
      <iframe
        ref={frame}
        srcDoc={html}
        sandbox="allow-same-origin"
        title="HTML 문서"
        className="block w-full border-0"
        style={{ height: 0, colorScheme: "light" }}
      />
    </div>
  );
}
