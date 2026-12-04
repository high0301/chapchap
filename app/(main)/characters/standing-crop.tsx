"use client";

import { useState } from "react";
import { STANDING_EDGE_FADE, STANDING_MOBILE_ASPECT } from "@/lib/types";

const HEIGHT = 200;
const WIDTH = Math.round(HEIGHT * STANDING_MOBILE_ASPECT);

/**
 * 배포용: 모바일 로그에서 이 스탠딩이 보이는 모습 미리보기와 가로 위치 조절.
 * 칸보다 넓은 이미지는 높이를 지킨 채 좌우가 잘리므로, 어디를 가운데로 둘지 고른다.
 * 좁은 이미지는 잘리지 않아 조절할 것이 없다.
 */
export function StandingCrop({
  src,
  value,
  onChange,
  disabled,
}: {
  src: string;
  value: number;
  onChange: (x: number) => void;
  disabled?: boolean;
}) {
  const [ratio, setRatio] = useState(0);
  const crop = ratio > STANDING_MOBILE_ASPECT;

  return (
    <div className="flex flex-col items-center gap-2" style={{ width: WIDTH + 16 }}>
      <p className="text-[11px] text-muted">모바일 미리보기</p>
      <div className="relative overflow-hidden rounded-md bg-wash/60" style={{ width: WIDTH, height: HEIGHT }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          // 이미 받아 둔 이미지는 hydrate 전에 load 가 끝나 onLoad 가 안 올 수 있어 complete 도 본다.
          ref={(el) => void (el?.complete && el.naturalHeight && setRatio(el.naturalWidth / el.naturalHeight))}
          src={src}
          alt=""
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          className={`absolute bottom-0 left-1/2 h-full -translate-x-1/2 ${crop ? "w-full object-cover" : "w-auto max-w-full object-contain object-bottom"}`}
          style={
            crop
              ? { objectPosition: `${value}% bottom`, maskImage: STANDING_EDGE_FADE, WebkitMaskImage: STANDING_EDGE_FADE }
              : undefined
          }
        />
      </div>
      {crop ? (
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          disabled={disabled}
          aria-label="모바일에서 보일 가로 위치"
          className="w-full accent-ink"
        />
      ) : (
        ratio > 0 && <p className="text-center text-[11px] text-muted">모바일에서도 잘리지 않습니다</p>
      )}
    </div>
  );
}
