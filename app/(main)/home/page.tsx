import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { getSiteSettings } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import { BlockCard, cellStyle, GRID_CLASS, gridStyle, type MainContent } from "./block-card";
import { HomeCard } from "./home-card";

/**
 * 배포용 홈. Settings → Home 에서 꾸민다 (lib/home-design.ts).
 * - 카드 그리드: 메인 카드(대제목·문구·날짜 세기·대표 이미지)와 글·이미지·이미지+글·링크 묶음 카드
 * - 메인 카드 모양: 카드(card) / 큰 제목(hero) / 대표 이미지와 나란히(split)
 * - 배경 이미지(흐림·어둡기)
 * 제목·대제목·문구·시작일은 Settings → Site 에서 정한다.
 */
export default function HomePage() {
  return (
    <main className="thin-scroll relative isolate flex flex-1 justify-center overflow-y-auto px-5 py-10 md:px-10 md:py-14">
      <Suspense fallback={null}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  // 로그인(또는 방문자) 확인을 겸해 요청 시점에 읽는다.
  await requireViewer("home");
  const s = await getSiteSettings();
  const { layout, bgBlur, bgDim, blocks } = s.home;
  const main: MainContent = {
    name: s.homeName,
    text: s.homeText,
    since: s.homeSince,
    image: s.homeImageVersion ? `/site-asset/home_image?v=${s.homeImageVersion}` : null,
    layout,
  };

  return (
    <>
      {s.homeBgVersion && (
        // 배경: 흐리게 깔고 바탕색을 덮어 글이 읽히게 한다. 가장자리가 비지 않게 살짝 키운다.
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center"
            style={{ backgroundImage: `url(/site-asset/home_bg?v=${s.homeBgVersion})`, filter: `blur(${bgBlur}px)` }}
          />
          <div className="absolute inset-0 bg-paper" style={{ opacity: bgDim / 100 }} />
        </div>
      )}

      <div className="w-full max-w-5xl self-start md:self-center">
        <HomeCard>
          <div className="flex items-center gap-2.5 text-muted">
            <span aria-hidden className="site-logo size-5 text-ink" />
            <span className="text-[13px] font-medium tracking-wide">{s.title}</span>
          </div>

          {/* 카드 그리드: 메인 카드도 다른 카드처럼 놓인다 (Settings → Home 에서 끌어서 옮기고 크기를 바꾼다) */}
          <div className={cn("mt-5", GRID_CLASS)} style={gridStyle}>
            {blocks.map((b) => (
              <div key={b.id} style={cellStyle(b)} className="min-w-0">
                <BlockCard block={b} main={main} />
              </div>
            ))}
          </div>
        </HomeCard>
      </div>
    </>
  );
}
