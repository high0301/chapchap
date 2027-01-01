"use client";

import { useEffect, useRef, useState } from "react";
import { toggleFold } from "./html-toggle";

/**
 * 올린 HTML 을 앱 화면 안에 그린다. HTML 안의 <style>·인라인 style 은 그대로 먹고, 앱의 CSS 와는 섞이지 않는다.
 * src 는 전용 CSP 를 가진 주소다 (/api/documents/[id]?view). srcDoc 으로 넣으면 앱의 CSP 를 물려받아 바깥 그림·CSS 가 막힌다.
 * sandbox 에 allow-scripts 를 주지 않아 HTML 안의 스크립트·폼은 돌지 않는다.
 * allow-same-origin 은 바깥(이 컴포넌트)에서 내용 높이를 재고 누르기를 받기 위해서다. 스크립트가 없으니 안의 내용이 앱을 건드릴 수는 없다.
 * iframe 높이를 내용에 맞춰 늘려서, 안쪽 스크롤 없이 페이지와 함께 내려가며 읽는다.
 */
export function HtmlFrame({ src }: { src: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = frame.current!;
    let width = 0;
    let attached: Document | null = null;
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
    // 접은글은 여닫고, 링크는 새 탭으로 열고, 문서 안 #자리 링크는 페이지를 그 자리로 내린다.
    const onClick = (e: MouseEvent) => {
      const at = e.target as Element | null;
      const a = at?.closest?.("a[href]");
      if (a) e.preventDefault();
      if (at?.closest && toggleFold(at)) return measure();
      if (!a) return;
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
    // 늦게 뜬 그림, 펼친 <details> 처럼 내용 높이가 바뀌면 다시 잰다
    const contentRo = new ResizeObserver(measure);
    const detach = () => {
      contentRo.disconnect();
      attached?.removeEventListener("click", onClick);
      attached?.removeEventListener("load", measure, true);
      attached?.removeEventListener("toggle", measure, true);
      attached = null;
    };
    const attach = () => {
      const doc = el.contentDocument;
      if (!doc?.body || doc.readyState === "loading" || doc.URL === "about:blank") return;
      if (doc !== attached) {
        detach();
        attached = doc;
        doc.addEventListener("click", onClick);
        doc.addEventListener("load", measure, true);
        doc.addEventListener("toggle", measure, true);
        contentRo.observe(doc.body);
        // 웹 글꼴이 늦게 들어오면 줄바꿈이 바뀌므로 다시 잰다
        doc.fonts?.ready.then(measure, () => {});
      }
      clearInterval(waiting);
      measure();
    };
    // load 는 바깥 그림을 다 받아야 오므로, 글을 읽어 들인 즉시 보이게 그 전부터 살핀다
    const waiting = setInterval(attach, 100);
    // 폭이 바뀌면 줄바꿈이 바뀌므로 다시 잰다
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (w === width) return;
      width = w;
      measure();
    });
    ro.observe(el.parentElement!);
    el.addEventListener("load", attach);
    attach();
    return () => {
      clearInterval(waiting);
      ro.disconnect();
      el.removeEventListener("load", attach);
      detach();
    };
  }, [src]);

  return (
    <div style={{ height }} className="overflow-hidden rounded-lg bg-white">
      <iframe
        ref={frame}
        src={src}
        sandbox="allow-same-origin"
        title="HTML 문서"
        className="block w-full border-0"
        style={{ height: 0, colorScheme: "light" }}
      />
    </div>
  );
}
