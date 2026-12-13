"use client";

import { Children, createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { A11y, FreeMode, Mousewheel } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import "swiper/css/free-mode";

/**
 * 머리줄 버튼이 펼치는 팝업(핸드아웃·이어진 글)을 그릴 자리.
 * 버튼은 슬라이더(transform·overflow hidden) 안에 있어, 팝업을 그 안에 두면 잘리므로 머리줄에 직접 붙인다.
 */
const PopupSlot = createContext<HTMLElement | null>(null);
export const HeaderPopupSlot = PopupSlot.Provider;

/** 머리줄 기준으로 놓이는 팝업. 위치는 머리줄(relative) 기준의 absolute 로 준다. */
export function HeaderPopup({ children }: { children: ReactNode }) {
  const slot = useContext(PopupSlot);
  return slot ? createPortal(children, slot) : children;
}

/**
 * 머리줄 오른쪽의 아이콘 버튼 줄. 좁은 화면에서 다 들어가지 않으면 좌우로 밀어서 넘긴다.
 * 다 들어가면 슬라이더가 잠겨 그냥 한 줄로 보인다. 넘칠 때는 가려진 쪽 끝을 옅게 흐린다.
 * 화면에서 숨긴(display: none) 버튼은 Swiper 가 칸으로 세지 않는다.
 */
export function HeaderTools({ children }: { children: ReactNode }) {
  const [fade, setFade] = useState({ start: false, end: false });
  const update = (s: SwiperInstance) =>
    setFade({ start: !s.isLocked && !s.isBeginning, end: !s.isLocked && !s.isEnd });
  const items = Children.toArray(children).filter(Boolean);
  const mask =
    fade.start || fade.end
      ? `linear-gradient(to right, ${fade.start ? "transparent, #000 20px" : "#000"}, ${fade.end ? "#000 calc(100% - 20px), transparent" : "#000"})`
      : undefined;
  return (
    // 제목이 다 밀려나지 않게 좁은 화면에서는 머리줄의 60% 까지만 차지한다
    <div className="ml-auto max-w-[60%] min-w-0 shrink md:max-w-none" style={{ maskImage: mask, WebkitMaskImage: mask }}>
      <Swiper
        modules={[A11y, FreeMode, Mousewheel]}
        slidesPerView="auto"
        freeMode={{ enabled: true, momentumRatio: 0.6 }}
        mousewheel={{ enabled: true, forceToAxis: true }}
        // 버튼이 여는 팝업(핸드아웃 보기 등 dialog)은 DOM 으로는 슬라이드 안에 있다.
        // 거기서 끌면 Swiper 가 밀기로 잡아 기본 동작을 막아서 글자를 고를(복사할) 수 없었다. 팝업 안에서는 밀지 않는다.
        noSwipingSelector="dialog, [role='dialog'], .swiper-no-swiping"
        // 탭으로 가려진 버튼에 가면 그 버튼이 보이게 밀어 준다
        a11y={{ enabled: true, slideRole: "presentation" }}
        onSwiper={update}
        onProgress={update}
        onLock={update}
        onUnlock={update}
        onResize={update}
        aria-label="로그 도구"
      >
        {items.map((child, i) => (
          <SwiperSlide key={i} className="w-auto! px-0.5">
            {child}
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
