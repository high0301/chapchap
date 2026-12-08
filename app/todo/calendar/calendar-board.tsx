"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CalendarMember } from "@/lib/calendar";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FormError } from "@/app/components/field";
import { SoundToggle } from "@/app/(main)/sound-toggle";
import {
  CHALLENGE_CUSTOM_DAYS_MAX,
  CHALLENGE_PERIODS,
  CHALLENGE_REWARD_MAX,
  CHALLENGE_TITLE_MAX,
  DEFAULT_STAMP,
  DEFAULT_TODO_STAMP,
  STAMP_DOTS,
  STAMP_IMAGES_MAX,
  TODO_STAMPS,
  challengeStatus,
  challengeXp,
  daysInclusive,
  daysInMonth,
  periodEndDay,
  stampView,
  weekdayOf,
  type CalendarData,
  type Challenge,
  type ChallengePeriod,
  type ChallengeStatus,
  type ChallengeSuccess,
  type StampImage,
} from "@/lib/challenge-shared";
import { TodoHeader, run } from "../todo-board";
import { checkChallenge, createChallenge, deleteChallenge, deleteStamp, seeStamps, setTodoStamp, uploadStamp } from "./actions";
import { CelebrationDialog, LevelCard } from "./level";
import { NaturalStamp, StampArt, slamStamp } from "./stamp";
import { saveCalendarImage } from "./export-image";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const dayOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** "2026-12-07" → "12.07" */
const short = (day: string) => day.slice(5).replace("-", ".");

/** 한 칸에 보여 줄 챌린지 도장 수. 넘치면 +n */
const CELL_MARKS = 3;

export function CalendarHeader({ children }: { children?: ReactNode }) {
  return (
    <TodoHeader title="Calendar">
      <div className="flex items-center gap-3">
        {children}
        <Link href="/todo" className="btn h-8 shrink-0 px-3 text-xs whitespace-nowrap">
          ← Todo
        </Link>
      </div>
    </TodoHeader>
  );
}

/**
 * 한 사람의 캘린더. readOnly 면 다른 회원의 캘린더를 구경만 한다(도장·챌린지·도장 그림을 바꿀 수 없다).
 */
export function CalendarBoard({
  initial,
  owner,
  members,
  meId,
  readOnly = false,
}: {
  initial: CalendarData;
  owner: CalendarMember;
  members: CalendarMember[];
  meId: number;
  readOnly?: boolean;
}) {
  const name = owner.name;
  const [data, setData] = useState(initial);
  const { today } = data;
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [selectedId, setSelectedId] = useState<number | null>(
    () => initial.challenges.find((c) => challengeStatus(c, initial.today) === "active")?.id ?? null,
  );
  const [success, setSuccess] = useState<ChallengeSuccess | null>(null);
  const [error, setError] = useState<string>();
  // 새 챌린지 폼. 값이 있으면 열려 있다(다시 도전이면 지난 설정으로 채워 둔다).
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Challenge | null>(null);
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(new Set<string>());

  const stamps = new Map(data.stamps.map((s) => [s.day, s.stamp]));
  const view = (key: string) => stampView(key, data.stampImages);
  const todoView = (key: string) => stampView(key, data.stampImages, DEFAULT_TODO_STAMP);
  const selected = data.challenges.find((c) => c.id === selectedId) ?? null;
  const selectable = !readOnly && selected && challengeStatus(selected, today) === "active" ? selected : null;
  const active = data.challenges.filter((c) => {
    const s = challengeStatus(c, today);
    return s === "active" || s === "upcoming";
  });
  const finished = data.challenges.filter((c) => {
    const s = challengeStatus(c, today);
    return s === "success" || s === "failed";
  });
  const successCount = data.challenges.filter((c) => c.completedAt).length;

  // 캘린더를 열면, 아직 못 본 할 일 도장을 이번 달 칸에 차례로 '꿍' 찍어 보인다.
  const introduced = useRef(false);
  useEffect(() => {
    if (introduced.current || readOnly) return;
    introduced.current = true;
    const unseen = initial.stamps.filter((s) => s.unseen);
    if (unseen.length === 0) return;
    unseen
      .map((s) => document.querySelector(`[data-mark="t-${s.day}"]`))
      .filter(Boolean)
      .slice(-5) // 너무 많으면 최근 다섯 개만
      .forEach((el, i) => slamStamp(el, { big: true, delay: 350 + i * 520 }));
    run(seeStamps);
  }, [initial.stamps, readOnly]);

  function moveMonth(delta: number) {
    setMonth(({ y, m }) => {
      const n = m + delta;
      return n < 1 ? { y: y - 1, m: 12 } : n > 12 ? { y: y + 1, m: 1 } : { y, m: n };
    });
  }

  function updateChallenge(id: number, patch: (c: Challenge) => Challenge) {
    setData((d) => ({ ...d, challenges: d.challenges.map((c) => (c.id === id ? patch(c) : c)) }));
  }

  /** 챌린지 도장을 찍거나 뗀다. 찍을 땐 화면에 먼저 그리고 '꿍' 모션을 보인 뒤 서버에 남긴다. */
  async function toggle(c: Challenge, day: string) {
    const key = `${c.id}-${day}`;
    if (busy.current.has(key)) return;
    busy.current.add(key);
    const checked = !c.checks.includes(day);
    const before = c.checks;
    // 찍는 순간 화면을 바로 그려야 그 자리를 찾아 모션을 붙일 수 있다
    flushSync(() =>
      updateChallenge(c.id, (x) => ({
        ...x,
        checks: checked ? [...x.checks, day].sort() : x.checks.filter((k) => k !== day),
      })),
    );
    if (checked) slamStamp(document.querySelector(`[data-mark="c-${c.id}-${day}"]`));
    const r = await run(() => checkChallenge(c.id, day, checked));
    busy.current.delete(key);
    setError(r.error);
    if (r.error) {
      updateChallenge(c.id, (x) => ({ ...x, checks: before }));
      return;
    }
    if (r.checks) {
      const checks = r.checks;
      updateChallenge(c.id, (x) => ({ ...x, checks }));
    }
    if (r.success) {
      const s = r.success;
      updateChallenge(c.id, (x) => ({ ...x, completedAt: new Date().toISOString(), xp: s.xp }));
      setData((d) => ({ ...d, xp: s.totalXp }));
      // 도장 모션이 끝난 뒤에 축하 팝업
      setTimeout(() => setSuccess(s), 900);
    }
  }

  async function remove() {
    if (!removing) return;
    setPending(true);
    const target = removing;
    const r = await run(() => deleteChallenge(target.id));
    setPending(false);
    setRemoving(null);
    setError(r.error);
    if (!r.error) {
      setData((d) => ({ ...d, challenges: d.challenges.filter((c) => c.id !== target.id) }));
      if (selectedId === target.id) setSelectedId(null);
    }
  }

  // ---------- 달력 칸 ----------
  const { y, m } = month;
  const lead = weekdayOf(dayOf(y, m, 1));
  const count = daysInMonth(y, m);
  const monthPrefix = `${y}-${pad(m)}`;
  const monthStamps = data.stamps.filter((s) => s.day.startsWith(monthPrefix)).length;

  async function saveImage() {
    if (saving) return;
    setSaving(true);
    try {
      await saveCalendarImage(data, y, m, name);
    } catch {
      setError("이미지를 만들지 못했어요.");
    }
    setSaving(false);
  }

  function canStamp(day: string) {
    return !!selectable && day >= selectable.startDay && day <= selectable.endDay && day <= today;
  }

  return (
    <>
      <CalendarHeader>
        <SoundToggle />
      </CalendarHeader>

      {members.length > 1 && <MemberSwitch members={members} ownerId={owner.id} meId={meId} />}

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-10 md:pt-6">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          {/* 달력 */}
          <section className="box-soft min-w-0 bg-paper">
            <div className="rule-b flex items-center justify-between gap-2 px-3 py-3 [--rule-inset:0.75rem] md:px-5 md:[--rule-inset:1.25rem]">
              <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달" className="flex size-8 items-center justify-center rounded-md hover:bg-wash">
                <Chevron dir="left" />
              </button>
              <div className="text-center">
                <h2 className="text-[17px] font-semibold tabular-nums">
                  {y}. {pad(m)}
                </h2>
                <p className="flex items-center justify-center gap-1 text-[11px] text-muted">
                  이번 달 할 일 100% 도장 <StampArt view={todoView(data.todoStamp)} size={16} /> {monthStamps}개
                </p>
              </div>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={saveImage}
                  disabled={saving}
                  aria-label="이번 달 캘린더를 이미지로 저장"
                  title="이미지로 저장"
                  className="mr-1 flex size-8 items-center justify-center rounded-md text-muted hover:bg-wash hover:text-ink disabled:opacity-40"
                >
                  <DownloadIcon />
                </button>
                {monthPrefix !== today.slice(0, 7) && (
                  <button
                    type="button"
                    onClick={() => setMonth({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })}
                    className="chip mr-1 px-2.5 py-1 text-[11px] text-muted hover:text-ink"
                  >
                    오늘
                  </button>
                )}
                <button type="button" onClick={() => moveMonth(1)} aria-label="다음 달" className="flex size-8 items-center justify-center rounded-md hover:bg-wash">
                  <Chevron dir="right" />
                </button>
              </div>
            </div>

            <p className="min-h-9 px-3 py-2 text-[12px] text-ink-soft md:px-5">
              {readOnly ? (
                <>
                  <b className="font-semibold">{name}</b>님의 캘린더를 구경하고 있어요 · 챌린지를 누르면 그 기간이 보여요
                </>
              ) : selectable ? (
                <>
                  <StampArt view={view(selectable.icon)} size={16} className="mr-1.5 align-[-3px]" />
                  <b className="font-semibold">{selectable.title}</b> 도장을 찍을 날을 눌러 주세요 · 다시 누르면 떼어져요
                </>
              ) : (
                <>할 일을 100% 끝낸 날엔 할 일 도장이 저절로 찍혀요. 챌린지를 고르면 직접 도장을 찍을 수 있어요.</>
              )}
            </p>

            <div className="grid grid-cols-7 gap-1 px-2 text-center text-[11px] text-muted md:px-3">
              {WEEK.map((w, i) => (
                <span key={w} className={`py-1.5 ${i === 0 ? "text-danger" : ""}`}>
                  {w}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 px-2 pb-2 md:px-3 md:pb-3">
              {Array.from({ length: lead }, (_, i) => (
                <span key={`b${i}`} className="aspect-square md:aspect-[1/0.9]" />
              ))}
              {Array.from({ length: count }, (_, i) => {
                const d = i + 1;
                const day = dayOf(y, m, d);
                const marks = data.challenges.filter((c) => c.checks.includes(day));
                // 고른 챌린지 도장은 늘 보이게 앞에 둔다
                marks.sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId));
                const stampable = canStamp(day);
                const inSelected = !!selected && day >= selected.startDay && day <= selected.endDay;
                const isToday = day === today;
                return (
                  <button
                    key={day}
                    type="button"
                    data-stamp-shake
                    disabled={!stampable}
                    onClick={() => selectable && toggle(selectable, day)}
                    aria-label={`${m}월 ${d}일${stamps.has(day) ? ", 할 일 100%" : ""}${marks.length ? `, 챌린지 도장 ${marks.length}개` : ""}`}
                    className={`@container relative aspect-square overflow-visible rounded-lg p-1 text-left transition-colors md:aspect-[1/0.9] md:p-1.5 ${
                      inSelected ? "cal-tint" : "bg-wash/50"
                    } ${stampable ? "cal-tint-hover cursor-pointer" : "cursor-default"}`}
                  >
                    {/* 버튼은 내용을 세로 가운데에 두므로, 날짜는 칸의 왼쪽 위 모서리에 따로 띄워 도장보다 위에 둔다 */}
                    <span
                      className={`absolute top-0.5 left-0.5 z-[4] inline-flex size-5 items-center justify-center text-[11px] tabular-nums md:size-6 md:text-[12px] ${
                        isToday ? "rounded-full bg-ink font-semibold text-paper" : weekdayOf(day) === 0 ? "text-danger" : day > today ? "text-muted" : ""
                      }`}
                    >
                      {d}
                    </span>
                    {/*
                      챌린지 도장은 그림을 늘리지 않고 원본 크기로 찍는다. 상자(칸의 대부분)는 그림이 놓일 자리이고,
                      그림이 상자보다 클 때만 맞춰 줄인다. 여럿이면 조금씩 비껴 겹치고, 고른 챌린지가 맨 위에 온다.
                    */}
                    {marks.slice(0, CELL_MARKS).map((c, i) => {
                      const n = Math.min(marks.length, CELL_MARKS);
                      const size = n === 1 ? 80 : 74 - (n - 1) * 4;
                      const offset = 16 + i * 6; // 왼쪽 위 날짜를 가리지 않게 비껴 둔다
                      return (
                        <NaturalStamp
                          key={c.id}
                          view={view(c.icon)}
                          mark={`c-${c.id}-${day}`}
                          className={`pointer-events-none absolute ${c.id === selectedId ? "z-[2]" : selected ? "z-[1] opacity-75" : "z-[1]"}`}
                          style={{ width: `${size}%`, height: `${size}%`, left: `${offset}%`, top: `${offset}%` }}
                        />
                      );
                    })}
                    {marks.length > CELL_MARKS && (
                      <span className="absolute bottom-0.5 left-1 z-[3] text-[9px] text-muted">+{marks.length - CELL_MARKS}</span>
                    )}
                    {/* 할 일 100% 도장은 칸 가득 배경으로, 조금 연하게 챌린지 도장보다 아래(z-0)에 깐다.
                        도트 그림이면 globals.css 의 .todo-stamp-size 로 16px 정수배에 맞춰 가운데 둔다 */}
                    {stamps.has(day) &&
                      (() => {
                        const v = todoView(stamps.get(day) ?? DEFAULT_TODO_STAMP);
                        const pixel = v.kind === "dot" || v.pixel;
                        return (
                          <StampArt
                            view={v}
                            mark={`t-${day}`}
                            className={`pointer-events-none absolute z-0 opacity-60 ${pixel ? "todo-stamp-size inset-0 m-auto" : "inset-[5%]"}`}
                          />
                        );
                      })()}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 레벨 + 챌린지 */}
          <div className="flex min-w-0 flex-col gap-4">
            <LevelCard name={name} xp={data.xp} successCount={successCount} />
            {error && <FormError>{error}</FormError>}

            {!readOnly && (
            <section className="box-soft bg-paper">
              <header className="rule-b flex items-center justify-between px-4 py-3 [--rule-inset:1rem] md:px-5 md:[--rule-inset:1.25rem]">
                <h2 className="label-caps text-[11px] text-muted">Stamps</h2>
                <span className="text-[11px] text-muted">할 일 100% 도장을 골라요</span>
              </header>
              <div className="px-4 py-3 md:px-5">
                <StampPicker
                  value={data.todoStamp}
                  builtins={TODO_STAMPS.map((t) => ({ key: t.key, label: t.label }))}
                  fallback={DEFAULT_TODO_STAMP}
                  images={data.stampImages}
                  onChange={async (key) => {
                    const prev = data.todoStamp;
                    setData((d) => ({ ...d, todoStamp: key }));
                    const r = await run(() => setTodoStamp(key));
                    setError(r.error);
                    if (r.error) setData((d) => ({ ...d, todoStamp: prev }));
                  }}
                  onData={setData}
                  onError={setError}
                  manage
                />
              </div>
            </section>
            )}

            <section className="box-soft bg-paper">
              <header className="rule-b flex items-center justify-between px-4 py-3 [--rule-inset:1rem] md:px-5 md:[--rule-inset:1.25rem]">
                <h2 className="label-caps text-[11px] text-muted">Challenge</h2>
                {!draft && !readOnly && (
                  <button type="button" onClick={() => setDraft(newDraft(today))} className="chip px-2.5 py-1 text-[12px] font-medium">
                    + 새 챌린지
                  </button>
                )}
              </header>

              {draft && (
                <ChallengeForm
                  draft={draft}
                  today={today}
                  images={data.stampImages}
                  onData={setData}
                  onCancel={() => setDraft(null)}
                  onCreated={(next) => {
                    setData(next);
                    setDraft(null);
                    const created = next.challenges[0];
                    if (created && challengeStatus(created, next.today) === "active") setSelectedId(created.id);
                  }}
                />
              )}

              {active.length === 0 && !draft && (
                <p className="px-4 py-6 text-center text-[12px] leading-relaxed text-muted md:px-5">
                  진행 중인 챌린지가 없어요.
                  {!readOnly && (
                    <>
                      <br />
                      해내고 싶은 걸 정하고, 성공하면 나에게 줄 선물도 약속해 봐요.
                    </>
                  )}
                </p>
              )}
              <ul className="flex flex-col gap-0.5 p-1.5 empty:hidden">
                {active.map((c) => (
                  <ChallengeCard
                    key={c.id}
                    challenge={c}
                    images={data.stampImages}
                    today={today}
                    selected={c.id === selectedId}
                    onSelect={() => setSelectedId(c.id === selectedId ? null : c.id)}
                    onStampToday={readOnly ? undefined : () => {
                      setSelectedId(c.id);
                      // 오늘이 보이는 달로 옮긴 뒤 찍는다
                      flushSync(() => setMonth({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
                      toggle(c, today);
                    }}
                    onDelete={readOnly ? undefined : () => setRemoving(c)}
                  />
                ))}
              </ul>
            </section>

            {finished.length > 0 && (
              <section className="box-soft bg-paper">
                <h2 className="label-caps rule-b px-4 py-3 text-[11px] text-muted [--rule-inset:1rem] md:px-5 md:[--rule-inset:1.25rem]">Finished</h2>
                <ul className="flex flex-col gap-0.5 p-1.5">
                  {finished.map((c) => (
                    <ChallengeCard
                      key={c.id}
                      challenge={c}
                      images={data.stampImages}
                      today={today}
                      selected={c.id === selectedId}
                      onSelect={() => setSelectedId(c.id === selectedId ? null : c.id)}
                      onRetry={
                        readOnly
                          ? undefined
                          : () => {
                              setDraft({ ...fromChallenge(c), startDay: today });
                            }
                      }
                      onDelete={readOnly ? undefined : () => setRemoving(c)}
                    />
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>

      <CelebrationDialog success={success} onClose={() => setSuccess(null)} />
      <ConfirmDialog
        open={!!removing}
        title="챌린지를 지울까요?"
        message={
          <>
            「{removing?.title}」와 찍어 둔 도장이 모두 사라져요.
            {removing?.completedAt && <> 달성해서 받은 경험치는 그대로 남아요.</>}
          </>
        }
        pending={pending}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

// ---------- 챌린지 카드 ----------

const STATUS_LABEL: Record<ChallengeStatus, string> = {
  upcoming: "시작 전",
  active: "진행 중",
  success: "성공",
  failed: "아쉬워요",
};

function ChallengeCard({
  challenge: c,
  images,
  today,
  selected,
  onSelect,
  onStampToday,
  onRetry,
  onDelete,
}: {
  challenge: Challenge;
  images: StampImage[];
  today: string;
  selected: boolean;
  onSelect: () => void;
  onStampToday?: () => void;
  onRetry?: () => void;
  onDelete?: () => void;
}) {
  const readOnly = !onDelete;
  const status = challengeStatus(c, today);
  const done = c.checks.length;
  const percent = Math.min(100, Math.round((done / c.goal) * 100));
  const length = daysInclusive(c.startDay, c.endDay);
  const left = daysInclusive(today, c.endDay);
  const periodLabel = CHALLENGE_PERIODS.find((p) => p.key === c.period)?.label ?? "";
  return (
    <li className={`rounded-lg transition-colors ${selected ? "cal-tint" : "hover:bg-wash"}`}>
      {/*
        카드 어디를 눌러도 고를 수 있게 한다(진행 막대·선물 줄 포함). 안의 버튼(오늘 도장·다시 도전·지우기)은 제 동작만 한다.
        키보드·스크린리더는 제목 줄 버튼으로 고른다.
      */}
      <div
        className="cursor-pointer px-2.5 py-3 md:px-3.5"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("button, a, input")) return;
          onSelect();
        }}
      >
        <button type="button" onClick={onSelect} className="flex w-full items-start gap-3 text-left" aria-pressed={selected}>
          <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center">
            <StampArt view={stampView(c.icon, images)} size={32} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[14px] font-semibold">{c.title}</span>
              <span
                className={`shrink-0 rounded-full px-2 py-px text-[10px] ${
                  status === "success"
                    ? "bg-ink text-paper"
                    : status === "active"
                      ? "bg-wash text-ink"
                      : "bg-wash text-muted"
                }`}
              >
                {STATUS_LABEL[status]}
                {status === "active" && ` · D-${left - 1 === 0 ? "day" : left - 1}`}
              </span>
            </span>
            <span className="mt-0.5 block text-[11px] text-muted tabular-nums">
              {short(c.startDay)} – {short(c.endDay)} · {periodLabel}
              {c.period === "custom" && ` ${length}일`} · {c.goal === length ? "매일" : `${c.goal}번`}
            </span>
          </span>
        </button>

        <div className="mt-3 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-wash">
            <div
              className="cal-accent-bg h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="text-[11px] text-ink-soft tabular-nums">
            {done}/{c.goal}
          </span>
        </div>

        <p className="mt-2.5 flex items-start gap-1.5 text-[12px] leading-relaxed">
          <span className="shrink-0 text-muted">🎁 {readOnly ? "약속한 선물" : "나를 위한 선물"}</span>
          <span className={`min-w-0 break-keep ${c.reward ? "text-ink" : "text-muted"}`}>{c.reward ?? "정하지 않았어요"}</span>
        </p>
        {status === "success" && <p className="mt-1 cal-accent-text text-[11px] font-medium">+{c.xp} XP 를 받았어요</p>}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onStampToday && status === "active" && !c.checks.includes(today) && (
            <button type="button" onClick={onStampToday} className="btn btn-solid h-8 px-3 text-xs">
              오늘 도장 꿍!
            </button>
          )}
          {status === "active" && c.checks.includes(today) && <span className="text-[11px] text-ink-soft">오늘 도장 완료 ✓</span>}
          {onRetry && (
            <button type="button" onClick={onRetry} className="btn h-8 px-3 text-xs">
              다시 도전
            </button>
          )}
          {onDelete && (
            <button type="button" onClick={onDelete} className="ml-auto text-[11px] text-muted hover:text-danger">
              지우기
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

// ---------- 새 챌린지 ----------

type Draft = {
  title: string;
  /** 도장 그림 key */
  icon: string;
  period: ChallengePeriod;
  days: number;
  startDay: string;
  /** 비우면 매일(기간의 날 수) */
  goal: number | null;
  reward: string;
};

const newDraft = (today: string): Draft => ({
  title: "",
  icon: DEFAULT_STAMP,
  period: "week",
  days: 14,
  startDay: today,
  goal: null,
  reward: "",
});

const fromChallenge = (c: Challenge): Draft => {
  const length = daysInclusive(c.startDay, c.endDay);
  return {
    title: c.title,
    icon: c.icon,
    period: c.period,
    days: c.period === "custom" ? length : 14,
    startDay: c.startDay,
    goal: c.goal === length ? null : c.goal,
    reward: c.reward ?? "",
  };
};

function ChallengeForm({
  draft: initial,
  today,
  images,
  onData,
  onCancel,
  onCreated,
}: {
  draft: Draft;
  today: string;
  images: StampImage[];
  /** 폼에서 도장 그림을 올렸을 때 새 캘린더 데이터 */
  onData: (data: CalendarData) => void;
  onCancel: () => void;
  onCreated: (data: CalendarData) => void;
}) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  const days = Math.min(CHALLENGE_CUSTOM_DAYS_MAX, Math.max(1, Math.floor(d.days) || 1));
  const endDay = periodEndDay(d.startDay || today, d.period, days);
  const length = daysInclusive(d.startDay || today, endDay);
  const goal = d.goal === null ? length : Math.min(length, Math.max(1, d.goal));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const r = await run(() =>
      createChallenge({ title: d.title, icon: d.icon, period: d.period, days, startDay: d.startDay, goal, reward: d.reward }),
    );
    setPending(false);
    setError(r.error);
    if (r.data) onCreated(r.data);
  }

  return (
    <form onSubmit={submit} className="m-1.5 flex flex-col gap-4 rounded-lg bg-wash/70 px-3 py-4 md:px-4">
      <label className="block">
        <span className="label-caps text-[11px] text-muted">무엇에 도전할까요</span>
        <input
          className="field"
          value={d.title}
          maxLength={CHALLENGE_TITLE_MAX}
          placeholder="예: 물 2L 마시기, 30분 산책"
          onChange={(e) => set({ title: e.target.value })}
          autoFocus
          required
        />
      </label>

      <fieldset>
        <legend className="label-caps text-[11px] text-muted">도장 그림</legend>
        <div className="mt-2">
          <StampPicker
            value={d.icon}
            builtins={STAMP_DOTS.map((t) => ({ key: t.key, label: t.label }))}
            images={images}
            onChange={(icon) => set({ icon })}
            onData={onData}
            onError={setError}
          />
        </div>
      </fieldset>

      <fieldset>
        <legend className="label-caps text-[11px] text-muted">기간</legend>
        <div className="seg mt-2 flex" role="radiogroup">
          {CHALLENGE_PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={d.period === p.key}
              onClick={() => set({ period: p.key })}
              className={`flex-1 px-2 py-1.5 text-[12px] transition-colors ${
                d.period === p.key ? "bg-ink text-paper" : "hover:bg-paper"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-[11px] text-muted">시작하는 날</span>
            <input
              type="date"
              className="field"
              value={d.startDay}
              onChange={(e) => set({ startDay: e.target.value })}
              required
            />
          </label>
          {d.period === "custom" && (
            <label className="block w-24">
              <span className="text-[11px] text-muted">며칠 동안</span>
              <input
                type="number"
                inputMode="numeric"
                className="field"
                min={1}
                max={CHALLENGE_CUSTOM_DAYS_MAX}
                value={d.days}
                onChange={(e) => set({ days: Number(e.target.value) })}
              />
            </label>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-muted tabular-nums">
          {short(d.startDay || today)} – {short(endDay)} · {length}일
        </p>
      </fieldset>

      <label className="block">
        <span className="label-caps text-[11px] text-muted">목표 도장 수</span>
        <span className="mt-1 flex items-center gap-2 text-[12px]">
          {length}일 중
          <input
            type="number"
            inputMode="numeric"
            className="field w-16 text-center"
            min={1}
            max={length}
            value={goal}
            onChange={(e) => set({ goal: Number(e.target.value) })}
          />
          번 찍으면 성공
        </span>
        <span className="mt-1 block text-[11px] text-muted">
          성공하면 +{challengeXp(goal)} XP
        </span>
      </label>

      <label className="block">
        <span className="label-caps text-[11px] text-muted">🎁 성공하면 나에게 줄 선물</span>
        <input
          className="field"
          value={d.reward}
          maxLength={CHALLENGE_REWARD_MAX}
          placeholder="예: 먹고 싶던 케이크 사 먹기"
          onChange={(e) => set({ reward: e.target.value })}
        />
      </label>

      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn h-9 px-4 text-xs" disabled={pending}>
          취소
        </button>
        <button type="submit" className="btn btn-solid h-9 px-4 text-xs" disabled={pending} aria-busy={pending}>
          {pending ? "만드는 중…" : "챌린지 시작"}
        </button>
      </div>
    </form>
  );
}

// ---------- 도장 그림 고르기 ----------

/**
 * 기본 그림(builtins: 챌린지는 도트 그림, 할 일 도장은 참 잘했어요 그림) + 내가 올린 그림 중 하나를 고른다. 마지막 칸(+)으로 그림을 올리면 바로 그 그림이 골라진다.
 * manage 면 내가 올린 그림을 지울 수 있다(캘린더 옆 Stamps 칸).
 */
function StampPicker({
  value,
  builtins,
  fallback,
  images,
  onChange,
  onData,
  onError,
  manage = false,
}: {
  value: string;
  builtins: { key: string; label: string }[];
  /** 기본 그림 key 를 그림으로 바꿀 때의 fallback (stampView 참고) */
  fallback?: string;
  images: StampImage[];
  onChange: (key: string) => void;
  onData: (data: CalendarData) => void;
  onError: (error: string | undefined) => void;
  manage?: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<StampImage | null>(null);
  const [pending, setPending] = useState(false);

  async function upload(f: File) {
    setUploading(true);
    const form = new FormData();
    form.set("image", f);
    const r = await run(() => uploadStamp(form));
    setUploading(false);
    onError(r.error);
    if (r.data) {
      onData(r.data);
      const added = r.data.stampImages.at(-1);
      if (added) onChange(added.key);
    }
  }

  async function remove() {
    if (!removing) return;
    setPending(true);
    const r = await run(() => deleteStamp(removing.id));
    setPending(false);
    setRemoving(null);
    onError(r.error);
    if (r.data) onData(r.data);
  }

  const tile = (key: string, selected: boolean) =>
    `flex size-10 items-center justify-center rounded-lg transition-colors ${selected ? "bg-wash ring-2 ring-ink/70" : "hover:bg-wash"}`;

  return (
    <>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="도장 그림">
        {builtins.map((dot) => (
          <button
            key={dot.key}
            type="button"
            role="radio"
            aria-checked={value === dot.key}
            title={dot.label}
            onClick={() => onChange(dot.key)}
            className={tile(dot.key, value === dot.key)}
          >
            <StampArt view={stampView(dot.key, images, fallback)} size={32} />
            <span className="sr-only">{dot.label}</span>
          </button>
        ))}
        {images.map((img) => (
          <span key={img.key} className="group relative">
            <button
              type="button"
              role="radio"
              aria-checked={value === img.key}
              title="내가 올린 그림"
              onClick={() => onChange(img.key)}
              className={tile(img.key, value === img.key)}
            >
              <StampArt view={img.view} size={32} />
              <span className="sr-only">내가 올린 그림</span>
            </button>
            {manage && (
              <button
                type="button"
                onClick={() => setRemoving(img)}
                aria-label="이 그림 지우기"
                className="absolute -top-1 -right-1 hidden size-4 items-center justify-center rounded-full bg-ink text-[10px] leading-none text-paper group-hover:flex focus-visible:flex"
              >
                ×
              </button>
            )}
          </span>
        ))}
        {images.length < STAMP_IMAGES_MAX && (
          <button
            type="button"
            onClick={() => file.current?.click()}
            disabled={uploading}
            aria-busy={uploading}
            title="내 도장 그림 올리기"
            className="flex size-10 items-center justify-center rounded-lg bg-wash/70 text-[18px] text-muted transition-colors hover:bg-wash hover:text-ink"
          >
            {uploading ? "…" : <PlusIcon />}
            <span className="sr-only">내 도장 그림 올리기</span>
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) upload(f);
          }}
        />
      </div>
      {manage && (
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          + 로 내 그림을 도장으로 올릴 수 있어요.
        </p>
      )}
      {manage && (
        <ConfirmDialog
          open={!!removing}
          title="이 도장 그림을 지울까요?"
          message="이 그림으로 찍힌 도장과 챌린지는 기본 하트 도장으로 바뀌어요."
          pending={pending}
          onConfirm={remove}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}

/** 누구의 캘린더를 볼지 고른다. 내 캘린더가 맨 앞이다. */
function MemberSwitch({ members, ownerId, meId }: { members: CalendarMember[]; ownerId: number; meId: number }) {
  const router = useRouter();
  const sorted = [...members].sort((a, b) => Number(b.id === meId) - Number(a.id === meId));
  return (
    <nav className="thin-scroll flex shrink-0 gap-1 overflow-x-auto px-4 py-2 md:px-10" aria-label="캘린더 구경하기">
      {sorted.map((mb) => {
        const current = mb.id === ownerId;
        return (
          <button
            key={mb.id}
            type="button"
            aria-current={current ? "page" : undefined}
            onClick={() => !current && router.push(mb.id === meId ? "/todo/calendar" : `/todo/calendar?u=${encodeURIComponent(mb.username)}`)}
            className={`shrink-0 rounded-full px-3 py-1 text-[12px] transition-colors ${current ? "bg-ink text-paper" : "chip text-ink-soft"}`}
          >
            {mb.id === meId ? "내 캘린더" : mb.name}
          </button>
        );
      })}
    </nav>
  );
}

function DownloadIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M8 3v10M3 8h10" strokeLinecap="round" />
    </svg>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d={dir === "left" ? "M7.5 2.5 4 6l3.5 3.5" : "M4.5 2.5 8 6 4.5 9.5"} />
    </svg>
  );
}
