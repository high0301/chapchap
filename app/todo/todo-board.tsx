"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { flushSync } from "react-dom";
import { unstable_isUnrecognizedActionError, unstable_rethrow, useRouter } from "next/navigation";
import { animate, utils } from "animejs";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FormError } from "@/app/components/field";
import { SoundToggle } from "@/app/(main)/sound-toggle";
import { burstParticles, pointOf } from "@/lib/particles";
import { playPop } from "@/lib/sfx";
import { formatShort } from "@/lib/time";
import {
  TODO_MAX_LENGTH,
  type Todo,
  type TodoCharacterImage,
  type TodoCharacterLine,
  type TodoColumn,
  type TodoParticle,
  type TodoReceivedGift,
  type TodoSound,
} from "@/lib/types";
import type { StampView } from "@/lib/challenge-shared";
import { addTodo, clearDoneTodos, deleteTodo, lockTodos, setTodoDaily, setTodoDone, unlockTodos } from "./actions";
import { InstallButton } from "./install-button";
import { StampArt, slamStamp } from "./calendar/stamp";

/** 대사를 하나도 등록하지 않았을 때 */
const DEFAULT_LINES = ["잘했어!", "하나 끝!", "좋아, 이 기세로!"];

/** current 가 아닌 0 ~ length-1 중 하나. 하나뿐이면 0. */
function randomOther(length: number, current: number) {
  if (length < 2) return 0;
  const n = Math.floor(Math.random() * (length - 1));
  return n >= current ? n + 1 : n;
}

/** 화면 맨 위 줄: 제목 + (보기 전환) + (홈 화면에 추가). 불러오는 동안은 제목만 그린다. 캘린더 화면도 같이 쓴다. */
export function TodoHeader({ title = "Todo", children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] md:px-10 md:pt-8">
      <div className="flex shrink-0 items-center gap-3">
        {/* 사이드바가 없으므로 로고로 사이트에 돌아간다 */}
        <Link href="/home" aria-label="Home" title="Home" className="text-ink transition-opacity hover:opacity-60">
          <span aria-hidden className="site-logo size-6 md:size-7" />
        </Link>
        <h1 className="label-caps text-[13px] text-muted">{title}</h1>
      </div>
      {children}
    </div>
  );
}

/** 서버 액션 응답을 이만큼 기다려도 없으면 페이지를 새로 불러온다 */
const ACTION_TIMEOUT_MS = 15_000;

/**
 * 투두의 서버 액션을 부른다.
 * Next 는 서버 액션을 한 번에 하나씩 차례로 보내므로, 하나가 응답 없이 멈추면(백그라운드에 있다 돌아와 끊긴 연결 등)
 * 그 뒤의 체크·추가도 모두 멈춰 무한 로딩이 된다. 그래서 오래 걸리면 페이지를 새로 불러와 줄을 비운다.
 * 앱을 띄워 둔 사이 새로 배포돼 액션을 찾지 못하면 바로 새로 불러오고, 연결이 끊겨 실패하면 오류를 돌려준다.
 */
export async function run<T extends { error?: string }>(action: () => Promise<T>): Promise<Partial<T>> {
  const timer = setTimeout(() => location.reload(), ACTION_TIMEOUT_MS);
  try {
    return await action();
  } catch (e) {
    unstable_rethrow(e); // 세션이 끝나 로그인 화면으로 보내는 경우
    if (unstable_isUnrecognizedActionError(e)) location.reload();
    return { error: "저장하지 못했어요. 연결을 확인하고 다시 해 주세요." } as Partial<T>;
  } finally {
    clearTimeout(timer);
  }
}

/** "both" 면 모든 칸을 나란히, 계정 id 면 그 사람 칸만 넓게 */
type View = "both" | number;

export function TodoBoard({ columns, meId }: { columns: TodoColumn[]; meId: number }) {
  const [view, setView] = useState<View>("both");
  const shown = (userId: number) => view === "both" || view === userId;
  const router = useRouter();

  // 설치한 앱은 닫지 않고 백그라운드에 오래 남는다. 처음 받은 목록을 계속 들고 있으면
  // 상대가 바꾼 것·날이 바뀐 '매일 새로' 목록이 반영되지 않으므로, 돌아올 때마다 목록을 다시 받는다.
  // 페이지를 새로 불러오지 않고 데이터만 받아 칸(Column)이 바꿔 끼우므로 화면이 깜빡이지 않는다.
  // (그 사이 새로 배포됐으면 Next 가 알아서 페이지를 새로 불러온다)
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);

  return (
    <>
      <TodoHeader>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
          {columns.length > 1 && <ViewSwitch columns={columns} view={view} onChange={setView} />}
          {/* 캐릭터를 누를 때의 소리. 사이트 효과음 설정과 같은 값이다. */}
          <Link
            href="/todo/calendar"
            aria-label="캘린더"
            title="캘린더 · 도장과 챌린지"
            className="flex size-7 items-center justify-center text-ink-soft transition-colors hover:text-ink"
          >
            <BadgeCheckIcon className="size-[18px]" />
          </Link>
          <SoundToggle />
          <InstallButton />
        </div>
      </TodoHeader>
      {/* 칸 너비(1fr ↔ 0fr)를 바꿔 숨는 칸은 접히고 남는 칸은 넓어진다 */}
      <div
        className="grid min-h-0 flex-1 transition-[grid-template-columns] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ gridTemplateColumns: columns.map((c) => (shown(c.userId) ? "1fr" : "0fr")).join(" ") }}
      >
        {columns.map((c, i) => (
          <Column key={c.userId} column={c} mine={c.userId === meId} left={i % 2 === 0} hidden={!shown(c.userId)} />
        ))}
      </div>
    </>
  );
}

function ViewSwitch({ columns, view, onChange }: { columns: TodoColumn[]; view: View; onChange: (v: View) => void }) {
  const options: { value: View; label: string }[] = [
    { value: "both", label: "함께" },
    ...columns.map((c) => ({ value: c.userId, label: c.name })),
  ];
  return (
    <div className="seg flex min-w-0" role="radiogroup" aria-label="보기">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={view === o.value}
          onClick={() => onChange(o.value)}
          className={`max-w-24 truncate rounded-md px-2.5 py-1 text-[11px] transition-colors md:px-3 ${
            view === o.value ? "bg-ink text-paper" : "text-ink-soft hover:bg-wash"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** gift 가 있으면 잠근 목록을 100% 해낸 순간의 특별한 말풍선(선물과 함께, 더 오래 떠 있다) */
type Speech = { key: number; text: string; gift?: TodoReceivedGift };

function Column({
  column,
  mine,
  left,
  hidden,
}: {
  column: TodoColumn;
  mine: boolean;
  left: boolean;
  /** 한 사람만 보기에서 접힌 칸. 너비가 0 으로 줄면서 흐려지고, 눌리거나 읽히지 않는다. */
  hidden: boolean;
}) {
  const [todos, setTodos] = useState(column.todos);
  const [daily, setDaily] = useState(column.daily);
  const [locked, setLocked] = useState(column.locked);
  const [gifts, setGifts] = useState(column.gifts);
  const [confirmUnlock, setConfirmUnlock] = useState(false);
  const [error, setError] = useState<string>();
  const [speech, setSpeech] = useState<Speech | null>(null);
  // 접으면 이름·완료율만 남기고 목록을 숨겨 캐릭터가 보이게 한다.
  const [collapsed, setCollapsed] = useState(false);
  // 목록이 100% 가 되어 오늘 캘린더에 도장이 찍힌 순간. 투두 상자 위에도 잠깐 '꿍' 찍어 보인다.
  const [stamp, setStamp] = useState<{ key: number; view: StampView } | null>(null);
  const lastLine = useRef(-1);
  // 서버가 뽑아 준 직전 대사. 다음엔 다른 대사가 나오게 알려 준다.
  const lastLineId = useRef<number | null>(null);
  const speechSeq = useRef(0);
  // 처음 받은 항목은 차례로 들어오고, 새로 추가한 항목은 바로 들어온다.
  const [initialIds] = useState(() => column.todos.map((t) => t.id));

  // 돌아와서 목록을 다시 받으면(TodoBoard) 새 값으로 바꿔 끼운다. 다시 마운트하지 않으므로 등장 모션은 새 항목에만 나온다.
  const [prevColumn, setPrevColumn] = useState(column);
  if (column !== prevColumn) {
    setPrevColumn(column);
    setTodos(column.todos);
    setDaily(column.daily);
    setLocked(column.locked);
    setGifts(column.gifts);
  }

  const done = todos.filter((t) => t.done).length;
  const percent = todos.length ? Math.round((done / todos.length) * 100) : 0;
  // 지난번 선물을 받은 목록이 남아 있으면 그걸 다 지워야 다시 잠글 수 있다.
  const rewardedLeft = todos.some((t) => t.rewarded);
  const lockable = mine && !locked && todos.length > 0 && done < todos.length && !rewardedLeft;

  /** 서버가 뽑아 준 대사(상대가 써 준 것)를 말한다. 없으면 기본 대사 중 하나. */
  function say(line: TodoCharacterLine | null | undefined) {
    let text: string;
    if (line) {
      lastLineId.current = line.id;
      text = line.body;
    } else {
      lastLine.current = randomOther(DEFAULT_LINES.length, lastLine.current);
      text = DEFAULT_LINES[lastLine.current];
    }
    setSpeech({ key: ++speechSeq.current, text });
  }

  async function toggle(todo: Todo) {
    const next = !todo.done;
    setTodos((list) => list.map((t) => (t.id === todo.id ? { ...t, done: next } : t)));
    const r = await run(() => setTodoDone(todo.id, next, lastLineId.current));
    setError(r.error);
    if (r.error) setTodos((list) => list.map((t) => (t.id === todo.id ? { ...t, done: todo.done } : t)));
    else if (r.reward) {
      // 잠근 목록을 100% 해냈다: 잠금이 풀리고, 이번 목록은 '선물 받은 목록'이 되며, 캐릭터가 선물을 건넨다.
      const { line, gift } = r.reward;
      setLocked(false);
      setTodos((list) => list.map((t) => ({ ...t, rewarded: true })));
      setGifts((list) => [gift, ...list]);
      setSpeech({ key: ++speechSeq.current, text: line, gift });
    } else if (next) say(r.line);
    if (r.stamped) showStamp(r.stamped);
  }

  function showStamp(view: StampView) {
    const key = Date.now();
    flushSync(() => setStamp({ key, view }));
    const mark = document.querySelector(`[data-mark="todo-${column.userId}"]`);
    slamStamp(mark, { big: true });
    setTimeout(() => {
      const fade = mark?.parentElement?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: "forwards" });
      const clear = () => setStamp((s) => (s?.key === key ? null : s));
      if (fade) fade.finished.then(clear, clear);
      else clear();
    }, 3200);
  }

  async function lock() {
    const r = await run(lockTodos);
    setError(r.error);
    if (!r.error) setLocked(true);
  }

  async function unlock() {
    const r = await run(unlockTodos);
    setError(r.error);
    if (!r.error) setLocked(false);
    setConfirmUnlock(false);
  }

  async function remove(id: number) {
    setTodos((list) => list.filter((t) => t.id !== id));
    setError((await run(() => deleteTodo(id))).error);
  }

  async function clearDone() {
    setTodos((list) => list.filter((t) => !t.done));
    setError((await run(clearDoneTodos)).error);
  }

  async function changeDaily() {
    const next = !daily;
    setDaily(next);
    const r = await run(() => setTodoDaily(next));
    setError(r.error);
    if (r.error) setDaily(!next);
    if (r.todos) setTodos(r.todos);
  }

  return (
    // 캐릭터가 칸 아래에 크게 서고, 투두 박스가 그 위에 떠 있다 (프로필 화면의 소개 박스처럼).
    <section
      inert={hidden}
      className={`relative min-h-0 min-w-0 overflow-hidden transition-opacity duration-500 ${hidden ? "opacity-0" : "opacity-100"}`}
    >
      <Character
        images={column.images}
        sound={column.sound}
        particle={column.particle}
        speech={speech}
        onSpeechEnd={() => setSpeech(null)}
        mine={mine}
        left={left}
      />
      <GiftBox gifts={gifts} name={column.name} left={left} />

      <div
        className={`absolute inset-x-2 top-3 z-10 flex max-h-[62%] min-w-40 flex-col box-pop overflow-hidden rounded-xl bg-paper/60 backdrop-blur-md md:inset-x-4 lg:top-[5%] lg:max-h-[84%] lg:w-[min(360px,60%)] ${
          left ? "lg:right-auto lg:left-[6%]" : "lg:right-[6%] lg:left-auto"
        }`}
      >
        {stamp && (
          <Link
            key={stamp.key}
            href="/todo/calendar"
            aria-label="오늘 캘린더에 할 일 도장이 찍혔어요"
            className="absolute -top-5 -right-3 z-20 md:-right-5"
          >
            <StampArt view={stamp.view} mark={`todo-${column.userId}`} className="size-24 md:size-28" />
          </Link>
        )}
        <header
          className={`rule-b px-3 pt-3 pb-3 [--rule-inset:0.75rem] after:transition-opacity after:duration-500 md:px-5 md:pt-5 md:pb-4 md:[--rule-inset:1.25rem] ${
            collapsed ? "after:opacity-0" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex min-w-0 items-center gap-1.5 text-muted">
              <span className="label-caps truncate text-[10px] md:text-[11px]">{column.name}</span>
              {locked && (
                <span title="잠금 중: 100% 가 되면 선물이 도착해요" className="flex shrink-0 items-center text-ink">
                  <LockIcon className="size-3" />
                  <span className="sr-only">잠금 중</span>
                </span>
              )}
            </h2>
            <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted tabular-nums">
              {done}/{todos.length}
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-expanded={!collapsed}
                aria-label={collapsed ? "목록 펼치기" : "목록 접기"}
                title={collapsed ? "목록 펼치기" : "목록 접기"}
                className="-mr-1 flex size-6 items-center justify-center hover:text-ink"
              >
                <svg
                  viewBox="0 0 12 12"
                  aria-hidden
                  className={`size-3 transition-transform duration-500 ${collapsed ? "rotate-180" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                >
                  <path d="M2.5 7.5 6 4l3.5 3.5" />
                </svg>
              </button>
            </span>
          </div>
          <Progress percent={percent} />
        </header>

        {/* 접기: 행 높이를 1fr ↔ 0fr 로 바꿔 내용 높이만큼 부드럽게 접히고 펼쳐진다 */}
        <div
          inert={collapsed}
          className={`grid min-h-0 shrink transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
          }`}
        >
          <div className="flex min-h-0 flex-col overflow-hidden">

            {mine &&
              (locked ? (
                <div className="rule-b flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-[12px] text-ink-soft [--rule-inset:0.75rem] md:px-5 md:[--rule-inset:1.25rem]">
                  <LockIcon className="size-3 shrink-0" />
                  잠금 중 · 100% 가 되면 선물이 도착해요
                </div>
              ) : (
                <AddTodo
                  onAdd={(todo) => {
                    setTodos((list) => [...list, todo]);
                    setError(undefined);
                  }}
                  onError={setError}
                />
              ))}
            {error && <FormError className="px-3 pt-2 text-xs md:px-5">{error}</FormError>}

            {/* 내용만큼만 커지다가 박스 최대 높이에 닿으면 목록만 스크롤한다 */}
            <ul className="thin-scroll min-h-0 shrink overflow-y-auto px-3 md:px-5">
              {todos.map((t) => {
                const order = initialIds.indexOf(t.id);
                return (
                  <TodoItem
                    key={t.id}
                    todo={t}
                    mine={mine}
                    removable={mine && !locked}
                    delay={order < 0 ? 0 : Math.min(order, 12) * 45 + 150}
                    onToggle={() => toggle(t)}
                    onDelete={() => remove(t.id)}
                  />
                );
              })}
              {todos.length === 0 && (
                <li className="py-8 text-center text-xs text-muted">{mine ? "할 일을 추가해 보세요." : "아직 할 일이 없습니다."}</li>
              )}
            </ul>

            {mine && (
              <div className="rule-t flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 text-[11px] text-muted [--rule-inset:0.75rem] md:px-5 md:[--rule-inset:1.25rem]">
                {locked ? (
                  <button type="button" onClick={() => setConfirmUnlock(true)} className="flex items-center gap-1 text-ink hover:text-danger">
                    <LockIcon className="size-3" open />
                    잠금 풀기
                  </button>
                ) : (
                  lockable && (
                    <button
                      type="button"
                      onClick={lock}
                      title="잠그면 100% 가 될 때까지 할 일을 추가·삭제할 수 없어요"
                      className="flex items-center gap-1 text-ink hover:opacity-60"
                    >
                      <LockIcon className="size-3" />
                      잠그기
                    </button>
                  )
                )}
                <button
                  type="button"
                  aria-pressed={daily}
                  onClick={changeDaily}
                  disabled={locked}
                  className="flex items-center gap-1.5 hover:text-ink disabled:opacity-40 disabled:hover:text-muted"
                >
                  <span
                    aria-hidden
                    className={`relative h-3 w-5 rounded-full border border-current transition-colors ${daily ? "bg-ink text-ink" : ""}`}
                  >
                    <span
                      className={`absolute top-1/2 left-0.5 size-1.5 -translate-y-1/2 rounded-full transition-transform duration-300 ${
                        daily ? "translate-x-2 bg-paper" : "bg-current"
                      }`}
                    />
                  </span>
                  매일 새로
                </button>
                {done > 0 && !locked && (
                  <button
                    type="button"
                    onClick={clearDone}
                    title={rewardedLeft ? "선물을 받은 목록을 지우면 다시 잠글 수 있어요" : undefined}
                    className={rewardedLeft ? "text-ink hover:opacity-60" : "hover:text-ink"}
                  >
                    완료 지우기
                  </button>
                )}
                <Link href="/todo/character" className="hover:text-ink">
                  캐릭터 편집
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {mine && (
        <ConfirmDialog
          open={confirmUnlock}
          title="잠금을 풀까요?"
          message="지금 풀면 이번 목록으로는 선물을 받을 수 없어요."
          confirmLabel="풀기"
          onCancel={() => setConfirmUnlock(false)}
          onConfirm={unlock}
        />
      )}
    </section>
  );
}

function LockIcon({ className, open }: { className?: string; open?: boolean }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="2.5" y="5.5" width="7" height="5" />
      <path d={open ? "M4 5.5V3.8a2 2 0 0 1 3.9-.6" : "M4 5.5V3.8a2 2 0 0 1 4 0v1.7"} />
    </svg>
  );
}

function GiftIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="2" y="6" width="12" height="3" />
      <path d="M3 9v5h10V9M8 6v8M8 6C6.5 3.5 4 3.5 4 5s4 1 4 1Zm0 0c1.5-2.5 4-2.5 4-1s-4 1-4 1Z" />
    </svg>
  );
}

/**
 * 칸 아래 바깥쪽 구석의 선물함. 잠근 목록을 100% 해낼 때마다 받은 선물이 쌓인다(= 달성 횟수).
 * 누르면 받은 선물 목록이 위로 펼쳐진다.
 */
function GiftBox({ gifts, name, left }: { gifts: TodoReceivedGift[]; name: string; left: boolean }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const count = useRef(gifts.length);

  // 새 선물이 들어오면 숫자가 한 번 튄다.
  useEffect(() => {
    if (gifts.length > count.current && countRef.current) {
      animate(countRef.current, { scale: [1.8, 1], duration: 600, ease: "outBack" });
    }
    count.current = gifts.length;
  }, [gifts.length]);

  // 바깥을 누르면 닫는다.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={boxRef} className={`absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 ${left ? "left-3" : "right-3"}`}>
      {open && (
        // 모바일은 칸(절반 폭)이 목록보다 좁고 칸 밖은 잘리므로, 화면 기준(fixed)으로 선물 버튼 바로 위에 거의 화면 폭으로 띄운다.
        // 넓은 화면은 칸 안에서 버튼 위로 펼친다.
        <div
          className={`flex max-h-[min(22rem,50dvh)] flex-col box-pop overflow-hidden rounded-xl bg-paper/90 backdrop-blur-md max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+2.75rem)] md:absolute md:bottom-full md:mb-2 md:w-60 ${
            left ? "md:left-0" : "md:right-0"
          }`}
        >
          <div className="rule-b shrink-0 px-4 py-3 [--rule-inset:1rem]">
            <span className="label-caps block text-[10px] text-muted">{name}</span>
            <span className="text-[13px]">
              받은 선물 <span className="tabular-nums">{gifts.length}</span> · 100% 달성{" "}
              <span className="tabular-nums">{gifts.length}</span>회
            </span>
          </div>
          <ul className="thin-scroll min-h-0 overflow-y-auto px-4">
            {gifts.map((g) => (
              <li key={g.id} className="flex items-center gap-3 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-2.5">
                {g.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={g.imageUrl} alt="" width={50} height={50} className="size-[50px] shrink-0 rounded-md object-cover shadow-sm" />
                ) : (
                  <span className="flex size-[50px] shrink-0 items-center justify-center rounded-lg bg-wash/70 text-muted">
                    <GiftIcon className="size-5" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[13px]">{g.name ?? "선물 없이 달성"}</span>
                  <span className="text-[11px] text-muted tabular-nums">{formatShort(g.receivedAt)}</span>
                </span>
              </li>
            ))}
            {gifts.length === 0 && (
              <li className="py-6 text-center text-xs leading-relaxed text-muted">
                목록을 잠그고 100% 를 해내면
                <br />
                선물이 여기에 쌓여요.
              </li>
            )}
          </ul>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${name} 받은 선물 ${gifts.length}개`}
        title="받은 선물"
        className="flex h-9 items-center gap-1.5 rounded-full bg-paper/85 px-3 text-ink shadow-lg backdrop-blur-md transition-colors hover:bg-ink hover:text-paper"
      >
        <GiftIcon className="size-4" />
        <span ref={countRef} className="inline-block text-[12px] tabular-nums">
          {gifts.length}
        </span>
      </button>
    </div>
  );
}

/** 완료율. 숫자는 이전 값에서 새 값까지 세고, 막대는 부드럽게 찬다. */
function Progress({ percent }: { percent: number }) {
  const numRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);

  useLayoutEffect(() => {
    const num = numRef.current;
    const bar = barRef.current;
    if (!num || !bar) return;
    const counter = { n: shown.current };
    const count = animate(counter, {
      n: percent,
      duration: 900,
      ease: "outExpo",
      modifier: utils.round(0),
      onUpdate: () => {
        shown.current = counter.n;
        num.textContent = String(counter.n);
      },
    });
    const fill = animate(bar, { scaleX: percent / 100, duration: 900, ease: "outExpo" });
    return () => {
      count.pause();
      fill.pause();
    };
  }, [percent]);

  return (
    <div className="mt-3">
      <div className="flex items-baseline gap-0.5">
        <span ref={numRef} className="text-[40px] leading-none font-extralight tabular-nums md:text-[56px]">
          0
        </span>
        <span className="text-sm text-muted">%</span>
      </div>
      <div className="relative mt-3 h-1 overflow-hidden bg-line-soft" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span ref={barRef} className="todo-bar absolute inset-0 origin-left bg-ink"
          // 애니메이션이 transform 을 쓰므로 시작값도 transform 으로 둔다 (Tailwind scale-x-0 는 scale 속성이라 겹쳐 곱해진다)
          style={{ transform: "scaleX(0)" }}
          data-full={percent === 100}
        />
      </div>
    </div>
  );
}

/** 쓰던 할 일 문구. 페이지를 새로 불러와도(run, 새 배포) 이어 쓸 수 있게 이 탭 동안 남겨 둔다. */
const DRAFT_KEY = "todo-draft";

const noSubscribe = () => () => {};

function readDraft() {
  try {
    return sessionStorage.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

function AddTodo({ onAdd, onError }: { onAdd: (todo: Todo) => void; onError: (error: string | undefined) => void }) {
  // 서버 화면에는 저장소가 없으므로 처음엔 빈 칸이고, 브라우저에 붙으면 남겨 둔 문구로 채운다. 고치기 시작하면 edited 를 쓴다.
  const saved = useSyncExternalStore(noSubscribe, readDraft, () => "");
  const [edited, setEdited] = useState<string | null>(null);
  const value = edited ?? saved;
  const [pending, setPending] = useState(false);

  function change(next: string) {
    setEdited(next);
    try {
      if (next) sessionStorage.setItem(DRAFT_KEY, next);
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch {}
  }

  async function submit() {
    if (!value.trim() || pending) return;
    setPending(true);
    const r = await run(() => addTodo(value));
    setPending(false);
    if (r.todo) {
      onAdd(r.todo);
      change("");
    } else onError(r.error);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="rule-b flex shrink-0 items-center gap-2 px-3 py-2 [--rule-inset:0.75rem] md:px-5 md:[--rule-inset:1.25rem]"
    >
      <input
        value={value}
        onChange={(e) => change(e.target.value)}
        maxLength={TODO_MAX_LENGTH}
        placeholder="할 일 추가"
        aria-label="할 일 추가"
        className="field min-w-0 flex-1 py-1.5 text-[14px]"
      />
      <button
        type="submit"
        disabled={pending || !value.trim()}
        aria-label="추가"
        className="flex size-8 shrink-0 items-center justify-center rounded-md bg-wash text-lg leading-none transition-colors hover:bg-ink hover:text-paper disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink"
      >
        +
      </button>
    </form>
  );
}

function TodoItem({
  todo,
  mine,
  removable,
  delay,
  onToggle,
  onDelete,
}: {
  todo: Todo;
  mine: boolean;
  /** 내 할 일이고 잠금 중이 아닐 때만 지울 수 있다 */
  removable: boolean;
  delay: number;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const boxRef = useRef<HTMLSpanElement>(null);
  const leaving = useRef(false);

  useLayoutEffect(() => {
    if (!ref.current) return;
    const a = animate(ref.current, { opacity: [0, 1], translateY: [10, 0], duration: 480, delay, ease: "outCubic" });
    return () => {
      a.revert();
    };
    // 처음 나타날 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    if (!todo.done && boxRef.current) {
      animate(boxRef.current, { scale: [0.6, 1.15, 1], duration: 420, ease: "outBack" });
    }
    onToggle();
  }

  function remove() {
    const el = ref.current;
    if (!el || leaving.current) return;
    leaving.current = true;
    el.style.overflow = "hidden";
    animate(el, {
      opacity: 0,
      translateX: 24,
      height: [el.offsetHeight, 0],
      paddingTop: 0,
      paddingBottom: 0,
      duration: 320,
      ease: "inOutCubic",
      onComplete: onDelete,
    });
  }

  return (
    <li ref={ref} className="group flex items-start gap-3 -mx-3 rounded-lg px-3 transition-colors hover:bg-wash py-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={todo.done}
        aria-label={todo.body}
        disabled={!mine}
        onClick={toggle}
        className="relative mt-[3px] flex size-4 shrink-0 items-center justify-center border border-line enabled:cursor-pointer"
      >
        <span
          ref={boxRef}
          aria-hidden
          className={`absolute inset-0 flex items-center justify-center bg-ink text-paper transition-opacity duration-200 ${
            todo.done ? "opacity-100" : "opacity-0"
          }`}
        >
          <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2 6.2 4.8 9 10 3" />
          </svg>
        </span>
      </button>
      <span className="min-w-0 flex-1 text-[14px] leading-snug">
        <span className="todo-strike" data-done={todo.done}>
          {todo.body}
        </span>
      </span>
      {removable && (
        <button
          type="button"
          onClick={remove}
          aria-label="삭제"
          className="-mr-1 shrink-0 px-1 text-[15px] leading-none text-muted hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          ×
        </button>
      )}
    </li>
  );
}

/** 칸 아래의 캐릭터. 누르면 소리·파티클과 함께 등록한 이미지 중 다른 것으로 바뀌고, 할 일을 끝내면 말풍선을 띄운다. */
function Character({
  images,
  sound,
  particle,
  speech,
  onSpeechEnd,
  mine,
  left,
}: {
  images: TodoCharacterImage[];
  /** 누를 때 나는 소리 (그 캐릭터 주인이 고른 것) */
  sound: TodoSound;
  /** 누를 때 튀어나오는 파티클 (그 캐릭터 주인이 고른 것) */
  particle: TodoParticle;
  speech: Speech | null;
  onSpeechEnd: () => void;
  mine: boolean;
  /** 왼쪽 칸이면 넓은 화면에서 가운데(오른쪽)로 모인다 */
  left: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [emote, setEmote] = useState<{ key: number; frame: number } | null>(null);
  const bodyRef = useRef<HTMLButtonElement>(null);
  const lastPokeRef = useRef(0);
  const speechRef = useRef(speech);
  const image = images[Math.min(index, images.length - 1)];
  const hasImage = Boolean(image);

  useEffect(() => {
    speechRef.current = speech;
  }, [speech]);

  // 가만히 두면 가끔 머리 위에 표정 말풍선을 띄운다. 두 캐릭터가 같이 뜨지 않게 간격을 무작위로 둔다.
  // 말하는 중이거나, 방금 눌렀거나, 화면이 안 보이면 이번 차례는 건너뛴다.
  useEffect(() => {
    if (!hasImage) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(tick, IDLE_EMOTE_MIN_MS + Math.random() * (IDLE_EMOTE_MAX_MS - IDLE_EMOTE_MIN_MS));
    };
    const tick = () => {
      const idle = Date.now() - lastPokeRef.current > IDLE_AFTER_POKE_MS;
      if (idle && !speechRef.current && document.visibilityState === "visible") {
        setEmote({ key: Date.now(), frame: Math.floor(Math.random() * EMOTE_FRAMES) });
      }
      schedule();
    };
    schedule();
    return () => clearTimeout(timer);
  }, [hasImage]);

  // 말할 때 한 번 뛴다.
  useLayoutEffect(() => {
    if (!speech || !bodyRef.current) return;
    animate(bodyRef.current, { translateY: [0, -14, 0], duration: 520, ease: "outQuad" });
  }, [speech]);

  function poke(e: React.MouseEvent<HTMLButtonElement>) {
    void playPop(sound);
    lastPokeRef.current = Date.now();
    setEmote(null);
    const { x, y } = pointOf(e);
    burstParticles(particle, x, y);
    if (images.length > 1) setIndex((i) => randomOther(images.length, i));
    if (bodyRef.current) animate(bodyRef.current, { scaleX: [1.08, 1], scaleY: [0.9, 1], duration: 500, ease: "outBack" });
  }

  return (
    // 칸 아래에 크게 선다. 넓은 화면에서는 투두 박스가 바깥쪽에 있으므로 가운데 쪽으로 모인다.
    <div
      className={`pointer-events-none absolute inset-x-0 top-[60%] bottom-0 flex items-end justify-center pb-[env(safe-area-inset-bottom)] lg:top-[46%] ${
        left ? "lg:justify-end lg:pr-[4%]" : "lg:justify-start lg:pl-[4%]"
      }`}
    >
      <div className={`relative ${image ? "h-full" : "mb-6 h-[55%]"}`}>
        {speech && <Bubble key={speech.key} text={speech.text} gift={speech.gift} onEnd={onSpeechEnd} />}
        {!speech && emote && <IdleEmote key={emote.key} frame={emote.frame} onEnd={() => setEmote(null)} />}
        <button ref={bodyRef} type="button" onClick={poke} aria-label="캐릭터" className="pointer-events-auto block h-full origin-bottom">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image.url} alt="" draggable={false} className="h-full w-auto max-w-none object-contain object-bottom select-none" />
          ) : (
            <span className="flex aspect-[3/5] h-full items-center justify-center rounded-lg bg-wash/70 px-2 text-center text-[11px] text-muted">
              {mine ? "캐릭터 편집에서 이미지를 올려 주세요" : "캐릭터"}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

/** 가만히 있을 때 표정 말풍선이 뜨는 간격(무작위)과, 누른 뒤 쉬는 시간 */
const IDLE_EMOTE_MIN_MS = 45_000;
const IDLE_EMOTE_MAX_MS = 120_000;
const IDLE_AFTER_POKE_MS = 10 * 60_000;
const IDLE_EMOTE_SHOW_MS = 5000;

/**
 * 표정 말풍선 도트 시트(public/particles/emotes.png, 16px 칸 9개).
 * 출처: GrafxKid "Mini FX, Items & UI" — CC0 1.0, 출처 표기 불필요.
 */
const EMOTE_SRC = "/particles/emotes.png";
const EMOTE_FRAMES = 9;
const EMOTE_SIZE = 48; // 16px × 3, 도트가 뭉개지지 않게 정수배

/** 캐릭터 머리 위에 잠깐 뜨는 표정 말풍선. 톡 튀어나와 살짝 흔들리다 사라진다. */
function IdleEmote({ frame, onEnd }: { frame: number; onEnd: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const onEndRef = useRef(onEnd);
  useLayoutEffect(() => {
    onEndRef.current = onEnd;
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = animate(el, { opacity: [0, 1], scale: [0, 1.15, 1], translateY: [8, 0], duration: 450, ease: "outBack" });
    const bob = animate(el, { rotate: [0, -6, 5, 0], duration: 900, delay: 500, ease: "inOutSine" });
    let fade: ReturnType<typeof animate> | undefined;
    const hide = setTimeout(() => {
      fade = animate(el, { opacity: 0, translateY: -8, scale: 0.8, duration: 280, ease: "inCubic", onComplete: () => onEndRef.current() });
    }, IDLE_EMOTE_SHOW_MS);
    return () => {
      clearTimeout(hide);
      fade?.pause();
      bob.revert();
      show.revert();
    };
  }, []);

  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2" aria-hidden>
      <span
        ref={ref}
        className="block origin-bottom bg-no-repeat [image-rendering:pixelated]"
        style={{
          width: EMOTE_SIZE,
          height: EMOTE_SIZE,
          backgroundImage: `url(${EMOTE_SRC})`,
          backgroundSize: `${EMOTE_FRAMES * EMOTE_SIZE}px ${EMOTE_SIZE}px`,
          backgroundPosition: `${-frame * EMOTE_SIZE}px 0`,
        }}
      />
    </span>
  );
}

const BUBBLE_MS = 2600;
/** 100% 달성 말풍선은 선물을 볼 시간을 주려고 더 오래 띄운다 */
const REWARD_BUBBLE_MS = 5200;

/** 꼬리 반폭·높이(px). 꼬리 끝은 몸통 아래 테두리 줄 가운데에서 이만큼 내려간다. */
const TAIL = 6.5;

function Bubble({ text, gift, onEnd }: { text: string; gift?: TodoReceivedGift; onEnd: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const giftRef = useRef<HTMLSpanElement>(null);
  const outlineRef = useRef<SVGPathElement>(null);
  const onEndRef = useRef(onEnd);
  useLayoutEffect(() => {
    onEndRef.current = onEnd;
  });

  // 몸통과 꼬리를 한 붓 경로로 그린다. 따로 그리면 확대 모션 중에 둘이 다르게 반올림돼 이음매가 벌어진다.
  // offsetWidth/Height 는 transform(모션)의 영향을 받지 않아서 마운트 때 한 번만 재면 된다.
  useLayoutEffect(() => {
    const el = ref.current;
    const path = outlineRef.current;
    if (!el || !path) return;
    const w = el.offsetWidth;
    const b = el.offsetHeight - 0.5; // 아래 테두리 줄 가운데
    const cx = Math.round(w / 2);
    path.setAttribute(
      "d",
      `M0.5 0.5H${w - 0.5}V${b}H${cx + TAIL}L${cx} ${b + TAIL}L${cx - TAIL} ${b}H0.5Z`,
    );
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = animate(el, { opacity: [0, 1], scale: [0.6, 1], translateY: [10, 0], duration: 420, ease: "outBack" });
    // 선물은 말풍선이 뜬 뒤 톡 튀어나온다.
    const pop = giftRef.current && animate(giftRef.current, { scale: [0, 1.15, 1], rotate: [-12, 6, 0], duration: 700, delay: 350, ease: "outBack" });
    let fade: ReturnType<typeof animate> | undefined;
    const hide = setTimeout(
      () => {
        fade = animate(el, { opacity: 0, translateY: -6, duration: 300, ease: "inCubic", onComplete: () => onEndRef.current() });
      },
      gift ? REWARD_BUBBLE_MS : BUBBLE_MS,
    );
    return () => {
      // 사라지는 도중에 다음 말풍선이 오면, 이 말풍선의 끝 알림이 새 말풍선을 지우지 않게 멈춘다.
      clearTimeout(hide);
      fade?.pause();
      pop?.revert();
      show.revert();
    };
    // 말풍선은 대사마다 새로 마운트된다(key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // 캐릭터 머리 위에 뜬다. 투두 박스와 겹치면 박스 위에 보인다.
    <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2">
      <div
        ref={ref}
        role="status"
        // 테두리 자리(1px)는 투명하게 남겨 두고, 바탕·테두리·꼬리는 아래 SVG 한 경로가 그린다.
        className="relative w-max max-w-[min(14rem,42vw)] origin-bottom border border-transparent px-3 py-2 text-center text-[13px] leading-snug shadow-[0_8px_20px_-8px_rgba(0,0,0,0.18)]"
      >
        <svg aria-hidden className="pointer-events-none absolute -inset-px size-[calc(100%+2px)] overflow-visible">
          <path ref={outlineRef} fill="var(--color-paper)" stroke="var(--color-line)" strokeWidth="1" strokeLinejoin="miter" />
        </svg>
        {gift && <span className="label-caps relative mb-1 block text-[9px] text-muted">100% 달성</span>}
        <span className="relative">{text}</span>
        {gift?.imageUrl && (
          <span ref={giftRef} className="relative mx-auto mt-2 mb-0.5 block w-max">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={gift.imageUrl} alt="" width={50} height={50} className="mx-auto size-[50px] object-cover" />
            <span className="mt-1 block text-[11px] text-ink-soft">{gift.name}</span>
          </span>
        )}
      </div>
    </div>
  );
}

/** 도장·챌린지 모음으로 가는 아이콘. Flaticon UIcons "badge-check" (regular chubby, 19029721). */
function BadgeCheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d="M21.262,8.435c-.059-.058-.117-.114-.176-.169,.002-.08,.003-.161,.003-.245,0-3.247-1.802-5.035-5.072-5.035-.087,0-.172,.001-.257,.004-.057-.06-.116-.121-.178-.182-1.183-1.171-2.316-1.716-3.57-1.716s-2.427,.561-3.598,1.72c-.06,.059-.117,.119-.173,.177-.084-.002-.17-.003-.258-.003-3.271,0-5.072,1.788-5.072,5.035,0,.082,0,.163,.004,.243-.06,.056-.118,.113-.178,.172-.746,.739-1.737,1.911-1.737,3.543,0,1.237,.585,2.444,1.738,3.586,.059,.058,.117,.114,.176,.169-.002,.08-.003,.161-.003,.245,0,3.247,1.802,5.035,5.072,5.035,.086,0,.172-.001,.256-.004,.058,.06,.117,.121,.179,.182,1.166,1.155,2.334,1.716,3.569,1.716,1.252,0,2.428-.561,3.599-1.72,.06-.059,.117-.119,.174-.178,.083,.002,.169,.003,.257,.003,3.271,0,5.072-1.788,5.072-5.035,0-.082,0-.163-.004-.243,.059-.056,.118-.113,.178-.172,.746-.739,1.737-1.911,1.737-3.543,0-1.237-.585-2.444-1.738-3.586Zm-1.407,5.709c-.148,.147-.293,.279-.435,.397-.253,.21-.387,.532-.357,.86,.018,.185,.026,.378,.026,.578,0,2.127-.919,3.035-3.072,3.035-.212,0-.409-.008-.595-.024-.322-.024-.645,.104-.854,.354-.118,.141-.251,.285-.393,.426-.773,.766-1.489,1.138-2.188,1.138-.435,0-1.133-.118-2.161-1.137-.15-.149-.284-.292-.403-.433-.191-.226-.471-.354-.764-.354-.03,0-.473,.03-.676,.03-2.153,0-3.072-.908-3.072-3.035,0-.21,.008-.404,.024-.585,.029-.33-.106-.653-.363-.862-.143-.117-.285-.248-.428-.388-.76-.752-1.145-1.479-1.145-2.164,0-.875,.612-1.595,1.146-2.124,.146-.145,.292-.279,.437-.399,.252-.211,.385-.532,.355-.859-.018-.185-.026-.378-.026-.577,0-2.127,.919-3.035,3.072-3.035,.212,0,.408,.007,.592,.024,.337,.032,.647-.104,.856-.354,.118-.141,.251-.285,.393-.426,.773-.766,1.489-1.138,2.188-1.138,.436,0,1.134,.118,2.161,1.136,.149,.149,.283,.292,.402,.433,.211,.25,.522,.38,.857,.351,.186-.017,.382-.026,.584-.026,2.153,0,3.072,.908,3.072,3.035,0,.21-.008,.404-.024,.585-.029,.33,.106,.653,.363,.862,.143,.117,.285,.248,.428,.388,.76,.752,1.145,1.479,1.145,2.164,0,.875-.612,1.595-1.146,2.124Z" />
      <path d="M15.548,9.04c-.49-.252-1.095-.06-1.347,.431-.969,1.879-2.196,2.941-2.849,3.411-.475-.331-1.182-.882-1.635-1.502-.326-.445-.951-.544-1.397-.218-.446,.326-.543,.952-.218,1.397,.98,1.342,2.669,2.333,2.74,2.375,.155,.09,.329,.136,.503,.136,.154,0,.309-.036,.451-.107,.101-.051,2.485-1.284,4.182-4.576,.253-.491,.061-1.094-.431-1.347Z" />
    </svg>
  );
}
