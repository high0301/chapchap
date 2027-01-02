"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { cx } from "@/lib/cx";
import { thumbUrl } from "@/lib/list-type";
import type { ThumbColsState } from "@/lib/thumb-cols";
import { LockMark } from "./secret";
import { useThumbCols } from "./thumb-cols";

export type ThumbItem = {
  title: string | null;
  /** 섬네일 id. 타입을 켜기 전에 쓴 글이나 읽을 수 없는 비밀글은 null (빈 상자로 보인다) */
  thumbId: number | null;
  /** 보일 모양 그대로의 작성일 (2026.10.31) */
  date: string;
  authorName: string | null;
  /** 게시판마다 있는 것만 넘긴다. 넘긴 종류만 COUNTS 순서대로 나열된다 */
  commentCount?: number;
  memoCount?: number;
  category?: { name: string } | null;
  secret: boolean;
  locked?: boolean;
};

/** 아래 줄에 나열할 수의 종류와 이름. 종류가 늘면 여기와 ThumbItem 에 더한다 */
const COUNTS = [
  { key: "commentCount", label: "댓글" },
  { key: "memoCount", label: "메모" },
] as const;

/** 목록 모양: 가로타입 1열 / 가로타입 2열 / 세로타입 */
type Shape = "row" | "row-2" | "card";
const ShapeContext = createContext<Shape>("row");

const LIST_CLASS = {
  row: { 1: "flex flex-col gap-0.5", 2: "grid grid-cols-2 gap-x-6 gap-y-0.5" },
  // 세로타입 1열은 섬네일이 지나치게 커지지 않게 너비를 묶는다. 여러 열은 3열, 좁은 화면(휴대폰)에서는 2열
  card: { 1: "flex max-w-xl flex-col gap-3", 2: "grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-3" },
};

/** state 는 getThumbList() 의 값. 오른쪽 위 버튼(ThumbColsButton)에서 고른 열 수로 그린다 */
export function ThumbList({ state, children, className }: { state: ThumbColsState; children: ReactNode; className?: string }) {
  const cols = useThumbCols(state);
  return (
    <ShapeContext value={state.layout === "card" ? "card" : cols === 2 ? "row-2" : "row"}>
      <ul className={cx(LIST_CLASS[state.layout][cols], className)}>{children}</ul>
    </ShapeContext>
  );
}

/**
 * 섬네일 리스트의 글 하나: 섬네일과 제목, 작성일·작성자·종류별 수(댓글, 메모). children 은 끝에 놓는 버튼 자리.
 * 가로타입은 섬네일이 왼쪽, 세로타입은 위. 가로타입도 2열에서 칸이 좁으면(휴대폰) 글이 읽히게 섬네일을 위로 올린다.
 */
export function ThumbRow({
  href,
  item,
  onClick,
  children,
}: {
  href: string;
  item: ThumbItem;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const shape = useContext(ShapeContext);
  return (
    <li className={cx("flex flex-wrap justify-end gap-x-4 gap-y-2 -mx-3 rounded-lg px-3 py-3 transition-colors hover:bg-wash", shape === "row" ? "items-center" : "@container content-start")}>
      <Link href={href} onClick={onClick} className={cx("group flex min-w-0", shape === "card" ? "w-full" : "flex-[1_1_16rem]", shape === "row" ? "gap-4" : "flex-col gap-2.5", shape === "row-2" && "@xs:flex-row @xs:gap-4")}>
        <div className={cx("flex aspect-[4/3] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-line-soft/60", shape === "row" ? "w-28 sm:w-36" : "w-full", shape === "row-2" && "@xs:w-32")}>
          {item.thumbId !== null ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbUrl(item.thumbId)}
              alt=""
              loading="lazy"
              className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            item.locked && <LockMark className="text-muted" />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 py-0.5">
          <p className="line-clamp-2 text-[15px] leading-snug break-words">
            {item.category && <span className="mr-2 rounded-md bg-wash px-1.5 py-0.5 text-[11px] font-medium text-ink-soft">{item.category.name}</span>}
            {item.secret && <LockMark className="mr-1.5 text-muted" />}
            <span className={cx((item.locked || !item.title) && "text-muted")}>
              {item.title ?? "무제"}
            </span>
          </p>
          <p className="text-[11px] leading-relaxed text-muted tabular-nums">
            {item.date} · {item.authorName ?? "알 수 없음"}
            {!item.locked && COUNTS.map(({ key, label }) => item[key] !== undefined && ` · ${label}\u00a0${item[key]}`)}
          </p>
        </div>
      </Link>
      {children && <div className="flex items-center gap-4">{children}</div>}
    </li>
  );
}
