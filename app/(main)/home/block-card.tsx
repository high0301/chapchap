import type { CSSProperties } from "react";
import { ArrowUpRight, ImageIcon } from "lucide-react";
import {
  blockAssetKey,
  HOME_GAP_PX,
  HOME_ROW_PX,
  type HomeAlign,
  type HomeBlock,
  type HomeLayout,
  type HomeVAlign,
} from "@/lib/home-design";
import { dayCountSince, formatLogDate } from "@/lib/time";
import { cn } from "@/lib/utils";
import { CountUp } from "./home-card";

/** 메인 카드에 그릴 내용 (Settings → Site 의 대제목·문구·시작일, Home 의 대표 이미지·모양) */
export type MainContent = { name: string; text: string; since: string | null; image: string | null; layout: HomeLayout };

/*
  배포용: 홈 카드 그리드. 홈 화면과 Settings → Home 의 편집 그리드가 같이 쓴다 (서버·클라이언트 둘 다에서 그린다).
  데스크톱 4칸: 카드를 x·y 자리에 그대로 놓는다. 휴대폰 2칸: 넓은 카드는 2칸으로 줄이고 위→아래 순서대로 빈자리를 채운다(dense).
  한 줄 높이는 HOME_ROW_PX.
*/

/** 카드 하나의 그리드 자리 (x칸·y줄에서 시작, 폭 w칸, 높이 h줄) */
export function cellStyle(b: Pick<HomeBlock, "x" | "y" | "w" | "h">): CSSProperties {
  return { "--x": b.x, "--y": b.y, "--w": b.w, "--h": b.h } as CSSProperties;
}

/** 그리드 틀. 데스크톱 칸 수는 gridStyle 의 --cols (Settings → Home) */
export const GRID_CLASS =
  "grid grid-flow-row-dense grid-cols-2 md:grid-cols-[repeat(var(--cols),minmax(0,1fr))] [&>*]:[grid-column:span_min(var(--w),2)] [&>*]:[grid-row:span_var(--h)] md:[&>*]:[grid-column:var(--x)/span_var(--w)] md:[&>*]:[grid-row:var(--y)/span_var(--h)]";
export const gridStyle = (cols: number) =>
  ({ "--cols": cols, gridAutoRows: `${HOME_ROW_PX}px`, gap: `${HOME_GAP_PX}px` }) as CSSProperties;

export const blockImageUrl = (b: { id: string; imageV: number | null }) =>
  b.imageV ? `/site-asset/${blockAssetKey(b.id)}?v=${b.imageV}` : null;

/** 가로 정렬: 글 / 버튼 줄 */
const TEXT: Record<HomeAlign, string> = { left: "text-left", center: "text-center", right: "text-right" };
const ROW: Record<HomeAlign, string> = { left: "justify-start", center: "justify-center", right: "justify-end" };
/** 세로 정렬 (flex-col 안). 글이 넘치면 위부터 보이게 safe 로. */
const COL: Record<HomeVAlign, string> = { top: "justify-start", center: "justify-center-safe", bottom: "justify-end-safe" };
/** 세로 정렬 (flex-row 안의 items) */
const ITEMS: Record<HomeVAlign, string> = { top: "items-start", center: "items-center", bottom: "items-end" };

/**
 * 카드 틀(테두리·그림자). 켜면 테마(카드·상자)가 정한 모양을 쓰고, 끄면 테마 값보다 앞서도록 inline 으로 지운다.
 * 테두리를 켰는데 테마가 테두리를 안 정했으면 옅은 선 1px (border-line-soft 는 레이어 안이라 테마 값이 있으면 테마가 이긴다).
 */
function frame(b: Pick<HomeBlock, "border" | "shadow">) {
  return {
    className: b.border ? "border border-line-soft" : undefined,
    style: { ...(!b.border && { borderWidth: 0 }), ...(!b.shadow && { boxShadow: "none" }) } as CSSProperties,
  };
}

/** 카드 내용. 카드 높이가 정해져 있어 넘치는 글은 아래가 흐리게 잘린다. main: 메인 카드 내용 */
export function BlockCard({ block, main, className }: { block: HomeBlock; main: MainContent; className?: string }) {
  const f = frame(block);
  const box = cn("box-soft relative h-full overflow-hidden rounded-2xl bg-paper", f.className, className);
  const style = f.style;
  switch (block.type) {
    case "main":
      return <MainCard main={main} box={box} style={style} frameClass={f.className} align={block.align} valign={block.valign} />;
    case "text":
      return (
        <section className={cn(box, "flex flex-col p-5", COL[block.valign], TEXT[block.align])} style={style}>
          {block.title && <h2 className="mb-2 text-[14px] font-semibold">{block.title}</h2>}
          <Body text={block.body} />
          <Fade />
        </section>
      );
    case "links":
      return (
        <section className={cn(box, "flex flex-col p-5", COL[block.valign], TEXT[block.align])} style={style}>
          {block.title && <h2 className="mb-3 text-[14px] font-semibold">{block.title}</h2>}
          <div className={cn("flex flex-wrap gap-2", ROW[block.align])}>
            {block.links.length === 0 && <p className="text-sm text-muted">링크를 더해 주세요.</p>}
            {block.links.map((l, i) => (
              <a
                key={i}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-full bg-wash px-3.5 py-2 text-[13px] font-medium transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                {l.label}
                <ArrowUpRight aria-hidden className="size-3.5 opacity-60" />
              </a>
            ))}
          </div>
        </section>
      );
    case "image": {
      const src = blockImageUrl(block);
      return (
        <figure className={box} style={style}>
          <Img src={src} />
          {block.caption && (
            <figcaption
              className={cn(
                "absolute inset-x-0 px-4 text-[13px] text-white",
                TEXT[block.align],
                block.valign === "top" && "top-0 bg-gradient-to-b from-black/55 to-transparent pt-3 pb-8",
                block.valign === "center" && "top-1/2 -translate-y-1/2 bg-black/40 py-3",
                block.valign === "bottom" && "bottom-0 bg-gradient-to-t from-black/55 to-transparent pt-8 pb-3",
              )}
            >
              {block.caption}
            </figcaption>
          )}
        </figure>
      );
    }
    case "imageText": {
      const src = blockImageUrl(block);
      return (
        <section className={cn(box, "flex flex-col")} style={style}>
          <div className="min-h-0 flex-[1.4]">
            <Img src={src} />
          </div>
          <div className={cn("relative flex min-h-0 flex-1 flex-col overflow-hidden p-4", COL[block.valign], TEXT[block.align])}>
            {block.title && <h2 className="mb-1 text-[14px] font-semibold">{block.title}</h2>}
            <Body text={block.body} />
            <Fade />
          </div>
        </section>
      );
    }
  }
}

/** 메인 카드: 모양(layout)에 따라 대표 이미지와 대제목·문구·날짜 세기를 놓는다 */
function MainCard({
  main,
  box,
  style,
  frameClass,
  align,
  valign,
}: {
  main: MainContent;
  box: string;
  /** 카드 틀(테두리·그림자) inline 값 / 테두리를 켰을 때의 클래스 */
  style: CSSProperties;
  frameClass: string | undefined;
  align: HomeAlign;
  valign: HomeVAlign;
}) {
  const heading = (big?: boolean) => (
    <div className={cn("min-w-0", TEXT[align])}>
      <h1
        className={cn(
          "leading-tight font-semibold tracking-tight break-keep",
          big ? "text-[34px] md:text-[52px] md:leading-[1.1]" : "text-[26px] md:text-[32px]",
        )}
      >
        {main.name}
      </h1>
      <div className={cn("mt-3 space-y-1 leading-[1.8] text-ink-soft", big ? "text-[15px] md:text-[16px]" : "text-[14px]")}>
        {main.text.split("\n").map((line, i) => (
          <p key={i}>{line || "\u00a0"}</p>
        ))}
      </div>
      {main.since && <DayPill since={main.since} className={ROW[align]} />}
    </div>
  );
  switch (main.layout) {
    case "hero":
      // 상자 없이 큰 제목, 대표 이미지는 오른쪽 (틀은 대표 이미지 상자에 건다)
      return (
        <section className={cn("relative flex h-full gap-6 overflow-hidden", ITEMS[valign])}>
          <div className="min-w-0 flex-1">{heading(true)}</div>
          {main.image && (
            <div
              className={cn("box-soft hidden h-full w-2/5 self-stretch shrink-0 overflow-hidden rounded-2xl sm:block", frameClass)}
              style={style}
            >
              <Img src={main.image} />
            </div>
          )}
        </section>
      );
    case "split":
      return (
        <section className={cn(box, "flex")} style={style}>
          {main.image && (
            <div className="h-full w-1/2 shrink-0">
              <Img src={main.image} />
            </div>
          )}
          <div className={cn("relative flex min-w-0 flex-1 flex-col overflow-hidden p-6 md:p-8", COL[valign])}>
            {heading()}
            <Fade />
          </div>
        </section>
      );
    default:
      return (
        <section className={cn(box, "flex flex-col")} style={style}>
          {main.image && (
            <div className="min-h-0 flex-1">
              <Img src={main.image} />
            </div>
          )}
          <div className={cn("relative shrink-0 overflow-hidden p-6 md:p-8", !main.image && cn("flex flex-1 flex-col", COL[valign]))}>
            {heading()}
          </div>
        </section>
      );
  }
}

/** 날짜 세기: D+일 · 시작일 */
function DayPill({ since, className }: { since: string; className?: string }) {
  return (
    // 카드가 좁아도 숫자가 쪼개지지 않게: D+숫자는 한 덩어리, 시작일은 자리가 없으면 아랫줄로
    <div className={cn("mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted", className)}>
      <span className="inline-flex items-baseline gap-1 rounded-full bg-wash px-3.5 py-1.5 whitespace-nowrap">
        <span className="text-[12px]">D+</span>
        <CountUp value={dayCountSince(since)} className="text-[20px] leading-none font-light text-ink tabular-nums" />
      </span>
      <span className="text-[11px] whitespace-nowrap tabular-nums">{formatLogDate(since)} 부터</span>
    </div>
  );
}

function Body({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="space-y-1 text-[13.5px] leading-[1.8] text-ink-soft">
      {text.split("\n").map((line, i) => (
        <p key={i}>{line || " "}</p>
      ))}
    </div>
  );
}

/** 카드 아래로 넘치는 글을 흐리게 */
function Fade() {
  return <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-paper to-transparent" />;
}

function Img({ src }: { src: string | null }) {
  if (!src) {
    return (
      <div className="flex size-full items-center justify-center bg-wash text-muted">
        <ImageIcon aria-hidden className="size-6" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="block size-full object-cover" draggable={false} />;
}
