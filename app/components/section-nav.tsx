"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Swiper as SwiperInstance } from "swiper";
import { FreeMode, Mousewheel } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/free-mode";
import { cx } from "@/lib/cx";

export type PageSection = { id: string; label: string };

/**
 * 긴 폼 화면(설정, 로그 작성·수정) 위에 붙어 있는 줄. PageShell 의 여백만큼 바깥으로 넓혀 화면 폭에 맞춘다.
 * children 은 탭 왼쪽에 놓을 것 (설정의 공용/개인 전환 등). 칸으로 가는 자리에는 SectionAnchor 나 scroll-mt-16 을 준다.
 * children 이 있으면 모바일에서는 탭이 그 아래 줄로 내려간다 (줄이 높아지므로 SectionAnchor 에 max-md:scroll-mt-25).
 * 이때 BGM 플레이어는 윗줄에만 걸려서 아래 줄은 비켜 설 필요가 없다.
 */
export function StickySectionBar({ sections, children }: { sections: PageSection[]; children?: ReactNode }) {
  return (
    <div
      data-section-bar
      className={cx(
        "sticky -top-8 z-20 -mx-5 mb-10 flex items-center gap-x-4 gap-y-2 border-b border-line-soft bg-paper/95 py-3 pl-5 backdrop-blur-md md:-top-14 md:-mx-14 md:pr-[max(3.5rem,var(--bgm-reserve,0px))] md:pl-14",
        children ? "pr-5 max-md:flex-wrap" : "pr-[max(1.25rem,var(--bgm-reserve,0px))]",
      )}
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
 * 탭이 줄보다 길면 swiper 로 밀어서 본다 (터치, 마우스 끌기, 트랙패드 가로 스크롤).
 */
export function SectionNav({ sections }: { sections: PageSection[] }) {
  const [active, setActive] = useState<string | undefined>(sections[0]?.id);
  const nav = useRef<HTMLDivElement>(null);
  const swiper = useRef<SwiperInstance | null>(null);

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

  // 글꼴이 늦게 들어오면 탭 너비가 달라지므로 다시 잰다
  useEffect(() => {
    document.fonts.ready.then(() => {
      if (swiper.current && !swiper.current.destroyed) swiper.current.update();
    });
  }, []);

  // 지금 칸의 탭이 줄 밖에 있으면 보이게 민다
  useEffect(() => {
    reveal(swiper.current, sections.findIndex((s) => s.id === active));
  }, [active, sections]);

  return (
    <div ref={nav} className="min-w-0 flex-1 max-md:basis-full max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-20px),transparent)]">
      <Swiper
        modules={[FreeMode, Mousewheel]}
        slidesPerView="auto"
        spaceBetween={4}
        freeMode
        mousewheel={{ forceToAxis: true }}
        // 마지막 탭이 오른쪽 흐려지는 폭(20px)에 가리지 않게 끝을 비운다
        slidesOffsetAfter={FADE}
        // 기본값에는 button 이 있어서, 방금 누른 탭을 다시 잡고 밀면 움직이지 않는다
        focusableElements="input, select, option, textarea, video, label"
        onSwiper={(s) => {
          swiper.current = s;
        }}
      >
        {sections.map((s, i) => (
          <SwiperSlide key={s.id} className="w-auto!">
            <button
              type="button"
              aria-current={active === s.id ? "location" : undefined}
              onFocus={(e) => {
                // 키보드로 옮겨 왔을 때만. 브라우저가 직접 스크롤한 만큼은 되돌리고 swiper 로 민다
                if (!e.currentTarget.matches(":focus-visible") || !swiper.current) return;
                swiper.current.el.scrollLeft = 0;
                reveal(swiper.current, i);
              }}
              onClick={() => {
                setActive(s.id);
                document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={cx(
                "label-caps block border-b px-2.5 py-1.5 text-[10px] whitespace-nowrap transition-colors",
                active === s.id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {s.label}
            </button>
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}

const FADE = 20;

/** index 번째 탭이 다 보이지 않으면 보이는 자리로 민다 */
function reveal(swiper: SwiperInstance | null, index: number) {
  if (!swiper || swiper.destroyed || index < 0) return;
  const left = swiper.slidesGrid[index];
  const right = left + swiper.slidesSizesGrid[index];
  const shown = -swiper.translate;
  if (left < shown || right > shown + swiper.width - FADE) swiper.slideTo(index);
}
