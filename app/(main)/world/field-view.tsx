import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { worldImageUrl, type WorldField, type WorldSpan } from "@/lib/types";
import { EmojiText } from "@/app/components/emoji-text";

// 필드 배치: 넓은 화면은 4칸, 중간은 2칸, 좁은 화면은 1칸으로 쌓는다. 높이(행)는 4칸일 때만 쓴다.
export const FIELD_GRID = "grid grid-cols-1 gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-4";

const SPAN: Record<WorldSpan, string> = {
  1: "",
  2: "sm:col-span-2",
  3: "sm:col-span-2 lg:col-span-3",
  4: "sm:col-span-2 lg:col-span-4",
};
const ROWS: Record<WorldSpan, string> = { 1: "", 2: "lg:row-span-2", 3: "lg:row-span-3", 4: "lg:row-span-4" };

export const fieldCell = (f: { span: WorldSpan; rows: WorldSpan }) => cx(SPAN[f.span], ROWS[f.rows]);

/** 필드 하나의 제목 + 값. 상자(배치)는 부르는 쪽이 그린다. */
export function FieldView({ field }: { field: WorldField }) {
  if (field.type === "heading") {
    return <h3 className="border-b border-line pb-2 text-base font-semibold">{field.title}</h3>;
  }
  return (
    <div className="flex h-full flex-col">
      {field.title && <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted">{field.title}</p>}
      <div className="min-h-0 flex-1">
        <Body field={field} />
      </div>
    </div>
  );
}

function Body({ field }: { field: Exclude<WorldField, { type: "heading" }> }) {
  switch (field.type) {
    case "text":
      return field.text ? <p className="text-sm leading-relaxed">{field.text}</p> : <Empty />;
    case "longtext":
      return field.text ? <p className="text-sm leading-7 whitespace-pre-wrap"><EmojiText text={field.text} /></p> : <Empty />;
    case "list":
      return field.items.length ? (
        <ul className="list-disc space-y-1 pl-4 text-sm leading-relaxed marker:text-muted">
          {field.items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      ) : (
        <Empty />
      );
    case "link":
      return field.url ? <LinkCard url={field.url} label={field.label} /> : <Empty />;
    case "image":
      return field.images.length ? <Images ids={field.images} rows={field.rows} /> : <Empty />;
  }
}

function Empty(): ReactNode {
  return <p className="text-sm text-muted/70">—</p>;
}

export function LinkCard({ url, label }: { url: string; label: string }) {
  let host = url;
  try {
    host = new URL(url).host;
  } catch {}
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group box-soft box-soft-hover flex items-center gap-3 px-3 py-2.5"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm group-hover:underline group-hover:underline-offset-4">{label || host}</span>
        <span className="block truncate text-[11px] text-muted">{label ? host : url}</span>
      </span>
      <span aria-hidden className="shrink-0 text-muted group-hover:text-ink">
        ↗
      </span>
    </a>
  );
}

/**
 * 한 장이면 크게, 여러 장이면 2칸 바둑판. 누르면 원본을 새 탭에서 연다.
 * 높이가 2행 이상인 필드의 한 장 이미지는 칸을 꽉 채워 잘라 보인다(세로로 긴 이미지가 행 높이를 늘리지 않게).
 */
function Images({ ids, rows }: { ids: number[]; rows: WorldSpan }) {
  if (ids.length === 1) {
    const fill = rows > 1;
    return (
      <a
        href={worldImageUrl(ids[0])}
        target="_blank"
        rel="noopener"
        className={cx("block", fill && "relative h-full")}
        style={fill ? { minHeight: `${rows * 7}rem` } : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- 크기별 이미지는 우리 API 가 만들어 준다 */}
        <img
          src={worldImageUrl(ids[0], 1600)}
          alt=""
          loading="lazy"
          className={cx("bg-wash", fill ? "absolute inset-0 size-full object-cover" : "h-auto w-full")}
        />
      </a>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-1">
      {ids.map((id) => (
        <li key={id}>
          <a href={worldImageUrl(id)} target="_blank" rel="noopener" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={worldImageUrl(id, 480)} alt="" loading="lazy" className="aspect-square w-full bg-wash object-cover" />
          </a>
        </li>
      ))}
    </ul>
  );
}
