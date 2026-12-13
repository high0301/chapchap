"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";

export type PageSection = { id: string; label: string };

/**
 * 긴 폼 화면(설정, 로그 작성·수정) 위에 붙어 있는 줄. PageShell 의 여백만큼 바깥으로 넓혀 화면 폭에 맞춘다.
 * children 은 탭 왼쪽에 놓을 것 (설정의 공용/개인 전환 등). 칸으로 가는 자리에는 SectionAnchor 나 scroll-mt-16 을 준다.
 */
export function StickySectionBar({ sections, children }: { sections: PageSection[]; children?: ReactNode }) {
  return (
    <div
      data-section-bar
      className="sticky -top-8 z-20 -mx-5 mb-10 flex items-center gap-4 border-b border-line-soft bg-paper/95 py-3 pr-[max(1.25rem,var(--bgm-reserve,0px))] pl-5 backdrop-blur-md md:-top-14 md:-mx-14 md:pr-[max(3.5rem,var(--bgm-reserve,0px))] md:pl-14"
    >
      {children}
      <SectionNav sections={sections} />
    </div>
  );
}

/** 칸 이동 탭이 찾아가는 자리. 위에 붙은 탭 줄에 가리지 않게 그만큼 띄워 멈춘다. */
export function SectionAnchor({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <div id={id} className={cx("scroll-mt-16", className)}>
      {children}
    </div>
  );
}

/**
 * 위에 붙어 있는 칸 이동 탭. 누르면 그 칸으로 스크롤하고,
 * 스크롤하는 동안 지금 보고 있는 칸을 표시한다. (스크롤 영역은 PageShell 의 <main>)
 */
export function SectionNav({ sections }: { sections: PageSection[] }) {
  const [active, setActive] = useState<string | undefined>(sections[0]?.id);
  const nav = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = nav.current;
    const main = el?.closest("main");
    if (!el || !main) return;
    const bar = el.closest<HTMLElement>("[data-section-bar]") ?? el;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = bar.getBoundingClientRect().bottom + 16;
      let current: string | undefined = sections[0]?.id;
      for (const s of sections) {
        const target = document.getElementById(s.id);
        if (target && target.getBoundingClientRect().top <= line) current = s.id;
      }
      // 맨 아래까지 내리면 마지막 칸 (짧아서 위까지 못 올라오는 칸)
      if (main.scrollTop + main.clientHeight >= main.scrollHeight - 2) current = sections.at(-1)?.id;
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    main.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [sections]);

  // 지금 칸의 탭이 가로 스크롤 밖에 있으면 보이게 옮긴다 (세로 스크롤은 건드리지 않는다)
  useEffect(() => {
    const el = nav.current;
    const tab = el?.querySelector<HTMLElement>(`[data-section="${active}"]`);
    if (!el || !tab) return;
    const left = tab.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft || left + tab.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: left - 16, behavior: "smooth" });
    }
  }, [active]);

  return (
    <div
      ref={nav}
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-20px),transparent)]"
    >
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          data-section={s.id}
          aria-current={active === s.id ? "location" : undefined}
          onClick={() => {
            setActive(s.id);
            document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className={cx(
            "label-caps shrink-0 border-b px-2.5 py-1.5 text-[10px] whitespace-nowrap transition-colors",
            active === s.id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
