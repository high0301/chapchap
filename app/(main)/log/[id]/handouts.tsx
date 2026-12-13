"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate } from "animejs";
import { FileText, X } from "lucide-react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { LinkCard } from "@/app/components/link-card";
import { LinkFields } from "@/app/components/link-fields";
import { LinkedText } from "@/app/components/linked-text";
import { FieldLabel } from "@/app/components/field";
import { HeaderPopup } from "./header-tools";
import { useReadOnly } from "@/app/components/read-only";
import { plainText } from "@/lib/chat-links";
import { formatDateTime } from "@/lib/time";
import { GALLERY_MAX_MB, HANDOUT_BODY_MAX, HANDOUT_TITLE_MAX, LOG_LINKS_MAX, handoutImageUrl, type BoardLink, type Handout } from "@/lib/types";
import { saveHandout } from "./handout-actions";

type Props = {
  logId: number;
  /** 다른 사람이 핸드아웃을 바꾸면 Room 이 올려 준다 → 목록을 다시 받는다 */
  version: number;
};

/**
 * 헤더 오른쪽 위의 핸드아웃 버튼과, 누르면 그 아래에 뜨는 플로팅 레이어.
 * 레이어의 항목을 누르면 레이어 팝업(모달)으로 그림과 설명을 크게 본다. 회원은 올리고 고치고 지울 수 있다.
 * 팝업의 핀 버튼을 누르면 작은 팝업(HandoutNotes)으로 작게 띄워 채팅을 보면서 같이 볼 수 있다.
 * 올린 핸드아웃은 공개하기 전까지 올린 사람에게만 보인다. 남이 공개하면 보고 있던 사람에게 바로 팝업으로 뜨고,
 * 아직 열어 보지 않은 것(unread)이 있으면 버튼에 알림 표시가 붙는다.
 */
export function Handouts({ logId, version }: Props) {
  const readOnly = useReadOnly();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Handout[] | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  // editing: 고치는 핸드아웃 · "new": 새로 올리기
  const [editing, setEditing] = useState<Handout | "new" | null>(null);
  const [notes, setNotes] = useNotes(logId);
  const wrapRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);

  // 처음 받은 목록의 안 본 것은 알림 표시만 하고, 그 뒤(보고 있는 동안) 새로 공개된 것은 바로 팝업으로 연다.
  const loadedOnce = useRef(false);
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/logs/${logId}/handouts`, { cache: "no-store" });
      if (!res.ok) return;
      const next = ((await res.json()) as { handouts: Handout[] }).handouts;
      setList(next);
      const fresh = next.find((h) => h.unread);
      // 다른 핸드아웃을 보고 있으면 가로채지 않는다 (알림 표시로 남는다).
      if (loadedOnce.current && fresh) setViewing((v) => v ?? fresh.id);
      loadedOnce.current = true;
    } catch {}
  }, [logId]);

  // 처음과, 다른 사람이 바꿨다는 신호가 올 때마다 받는다 (버튼의 개수도 맞춘다).
  useEffect(() => {
    void load();
  }, [load, version]);

  // 지워진 핸드아웃의 작은 팝업은 치운다.
  useEffect(() => {
    if (!list) return;
    setNotes((prev) => {
      const next = prev.filter((n) => list.some((h) => h.id === n.id));
      return next.length === prev.length ? prev : next;
    });
  }, [list, setNotes]);

  function pin(h: Handout) {
    setViewing(null);
    setOpen(false);
    setNotes((prev) => {
      const width = Math.min(NOTE_WIDTH, window.innerWidth - 16);
      const rest = prev.filter((n) => n.id !== h.id);
      const old = prev.find((n) => n.id === h.id);
      // 이미 띄운 것은 맨 위로 올리고 펼친다. 새것은 오른쪽 위에서 조금씩 비켜 놓는다.
      const note = old
        ? { ...old, open: true }
        : { id: h.id, x: window.innerWidth - width - 16, y: 80 + (prev.length % 6) * 40, open: false };
      return [...rest, note];
    });
  }

  // 레이어 바깥을 누르거나 Esc 로 닫는다. 팝업(dialog)이 떠 있으면 팝업이 먼저 닫힌다.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !layerRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    const el = layerRef.current;
    const a = el ? animate(el, { opacity: [0, 1], translateY: [-8, 0], duration: 260, ease: "outCubic" }) : null;
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      a?.revert();
    };
  }, [open]);

  const current = viewing === null ? null : (list?.find((h) => h.id === viewing) ?? null);
  const count = list?.length ?? 0;
  const unread = list?.some((h) => h.unread) ?? false;

  // 팝업으로 연 안 본 핸드아웃은 확인한 것으로 남긴다.
  const openedUnread = current?.unread ? current.id : null;
  useEffect(() => {
    if (openedUnread === null) return;
    void (async () => {
      try {
        const res = await fetch(`/api/logs/${logId}/handouts/${openedUnread}/read`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!res.ok) return;
        setList((prev) => prev && prev.map((h) => (h.id === openedUnread ? { ...h, unread: false } : h)));
      } catch {}
    })();
  }, [logId, openedUnread]);

  // 모바일에서는 버튼이 오른쪽 끝에 있지 않아 버튼 기준으로 펼치면 화면 왼쪽으로 잘린다.
  // 그래서 md 미만에서는 relative 를 빼서 레이어를 헤더(room.tsx header, relative) 오른쪽에 맞춘다.
  return (
    <div ref={wrapRef} className="flex items-center">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`핸드아웃 (${count})${unread ? " · 확인 안 한 핸드아웃 있음" : ""}`}
        title={unread ? "확인 안 한 핸드아웃이 있습니다" : "핸드아웃"}
        // 배포용: 머리줄의 다른 둥근 버튼(책갈피)과 같은 모양
        className={`relative flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-[11px] tabular-nums transition-colors ${
          open ? "bg-primary text-primary-foreground hover:bg-primary" : `${unread ? "text-ink" : "text-muted"} hover:bg-wash hover:text-ink`
        }`}
      >
        <FileText aria-hidden className="size-4" />
        {count}
        {unread && <span aria-hidden className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-danger ring-2 ring-paper" />}
      </button>

      {/* 버튼 줄(슬라이더) 안에 두면 잘리므로 머리줄에 붙인다 */}
      {open && (
        <HeaderPopup>
        <div
          ref={layerRef}
          role="region"
          aria-label="핸드아웃"
          className="absolute top-full right-0 z-40 mt-2 box-pop flex max-h-[min(70dvh,560px)] w-[min(22rem,calc(100vw-24px))] flex-col overflow-hidden bg-paper"
        >
          <div className="rule-b flex h-12 shrink-0 items-center justify-between pr-2 pl-4 [--rule-inset:1rem]">
            <span className="text-[13px] font-semibold">핸드아웃</span>
            {!readOnly && (
              <button
                type="button"
                onClick={() => setEditing("new")}
                className="chip px-3 py-1 text-[12px] text-muted hover:text-ink"
              >
                + 올리기
              </button>
            )}
          </div>
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-3">
            {list === null ? (
              <p className="py-8 text-center text-[13px] text-muted">불러오는 중…</p>
            ) : list.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-muted">
                {readOnly ? "아직 핸드아웃이 없습니다." : "지도·편지·단서 같은 자료를 올려 두고 함께 보세요."}
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-2.5">
                {list.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => setViewing(h.id)}
                      className="group box-soft box-soft-hover block w-full overflow-hidden bg-paper text-left"
                    >
                      <span className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-wash">
                        {h.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={handoutImageUrl(logId, h.id, h.image.v, true)}
                            alt=""
                            loading="lazy"
                            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <span className="line-clamp-4 px-3 text-[11px] leading-relaxed whitespace-pre-line text-muted">
                            {plainText(h.body) || "내용 없음"}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1.5 px-2 py-1.5">
                        <span className="min-w-0 flex-1 truncate text-[12.5px]">{h.title}</span>
                        {h.unread && <span className="shrink-0 rounded-full bg-danger px-1.5 py-px text-[9.5px] font-medium text-paper">New</span>}
                        {!h.published && <span className="shrink-0 text-[10px] text-muted">비공개</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        </HeaderPopup>
      )}

      <HandoutViewer
        logId={logId}
        handout={current}
        onClose={() => setViewing(null)}
        onPin={pin}
        onEdit={(h) => setEditing(h)}
        onDeleted={(next) => {
          setList(next);
          setViewing(null);
        }}
        onPublished={setList}
      />
      {editing !== null && (
        <HandoutForm
          logId={logId}
          handout={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setList(next);
            setEditing(null);
            // 새로 올렸으면 바로 열어 본다
            if (editing === "new") setViewing(next[next.length - 1]?.id ?? null);
          }}
        />
      )}
      {list && (
        <HandoutNotes
          logId={logId}
          list={list}
          notes={notes}
          setNotes={setNotes}
          onExpand={(id) => setViewing(id)}
        />
      )}
    </div>
  );
}

// ---------- 작은 팝업 ----------

const NOTE_WIDTH = 288; // 18rem
type Note = { id: number; x: number; y: number; open: boolean };

/** 띄운 작은 팝업 목록. 위치·펼침은 로그마다 이 브라우저에 남긴다 (다시 들어와도 그 자리에). */
function useNotes(logId: number) {
  const key = `handout-notes:${logId}`;
  const [notes, setNotes] = useState<Note[]>([]);
  const loaded = useRef(false);

  useEffect(() => {
    loaded.current = false;
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(raw)) {
        setNotes(
          raw.filter(
            (n): n is Note =>
              n && Number.isInteger(n.id) && typeof n.x === "number" && typeof n.y === "number" && typeof n.open === "boolean",
          ),
        );
      }
    } catch {}
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      if (notes.length) localStorage.setItem(key, JSON.stringify(notes));
      else localStorage.removeItem(key);
    } catch {}
  }, [key, notes]);

  return [notes, setNotes] as const;
}

/**
 * 화면 어디든 옮겨 둘 수 있는 작은 핸드아웃 팝업.
 * 접으면 제목만, 제목을 누르면 펼친다. 바깥을 눌러도 닫히지 않고 흐려지기만 한다.
 */
function HandoutNotes({
  logId,
  list,
  notes,
  setNotes,
  onExpand,
}: {
  logId: number;
  list: Handout[];
  notes: Note[];
  setNotes: React.Dispatch<React.SetStateAction<Note[]>>;
  onExpand: (id: number) => void;
}) {
  // 마지막으로 누른 작은 팝업. 바깥을 누르면 null → 모두 흐려진다.
  const [focused, setFocused] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [, setViewport] = useState(0);
  const [stack, setStack] = useState<number[]>([]);

  useEffect(() => {
    setMounted(true);
    // 창 크기가 바뀌면 화면 밖으로 나간 작은 팝업을 다시 안으로 (clamp 는 그릴 때 한다)
    const onResize = () => setViewport((v) => v + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-handout-note]")) setFocused(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  if (!mounted || notes.length === 0) return null;

  const update = (id: number, patch: Partial<Note>) =>
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  // 누른 작은 팝업을 맨 위로. DOM 순서를 바꾸면 끌기(pointer capture)가 끊기므로 z-index 로만 올린다.
  const raise = (id: number) => {
    setFocused(id);
    setStack((prev) => (prev[prev.length - 1] === id ? prev : [...prev.filter((x) => x !== id), id]));
  };

  return createPortal(
    <>
      {notes.map((n) => {
        const h = list.find((x) => x.id === n.id);
        if (!h) return null;
        return (
          <HandoutNote
            key={n.id}
            logId={logId}
            handout={h}
            note={n}
            dim={focused !== n.id}
            z={46 + stack.indexOf(n.id)}
            onFocus={() => raise(n.id)}
            onMove={(x, y) => update(n.id, { x, y })}
            onToggle={() => update(n.id, { open: !n.open })}
            onExpand={() => onExpand(n.id)}
            onClose={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
          />
        );
      })}
    </>,
    document.body,
  );
}

function HandoutNote({
  logId,
  handout,
  note,
  dim,
  z,
  onFocus,
  onMove,
  onToggle,
  onExpand,
  onClose,
}: {
  logId: number;
  handout: Handout;
  note: Note;
  dim: boolean;
  z: number;
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onToggle: () => void;
  onExpand: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const [live, setLive] = useState<{ x: number; y: number } | null>(null);

  const width = Math.min(NOTE_WIDTH, window.innerWidth - 16);
  const clamp = (x: number, y: number) => {
    const h = ref.current?.offsetHeight ?? 40;
    return {
      x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - width - 8)),
      // 제목 줄은 늘 화면 안에 남긴다
      y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - Math.min(h, 44) - 8)),
    };
  };
  const pos = clamp(live?.x ?? note.x, live?.y ?? note.y);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = animate(el, { scale: [0.92, 1], duration: 240, ease: "outCubic" });
    return () => {
      a.revert();
    };
  }, []);

  // 제목 줄을 끌면 옮기고, 거의 안 움직이고 떼면 펼치기/접기
  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    if ((e.target as Element).closest("button[data-note-action]")) return;
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    d.moved = true;
    setLive({ x: e.clientX - d.dx, y: e.clientY - d.dy });
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) {
      onMove(pos.x, pos.y);
      setLive(null);
    } else onToggle();
  }

  return (
    <div
      ref={ref}
      data-handout-note
      role="dialog"
      aria-label={`핸드아웃 메모: ${handout.title}`}
      onPointerDownCapture={onFocus}
      style={{ left: pos.x, top: pos.y, width, zIndex: z }}
      className={`box-pop fixed flex flex-col overflow-hidden bg-paper text-ink transition-opacity duration-200 hover:opacity-100 ${dim ? "opacity-55" : "opacity-100"}`}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setLive(null);
        }}
        className={`flex h-10 shrink-0 cursor-grab touch-none items-center gap-2 pr-1.5 pl-3 select-none active:cursor-grabbing ${note.open ? "rule-b [--rule-inset:0.75rem]" : ""}`}
      >
        <span className="text-[10px] text-muted" aria-hidden>
          {note.open ? "▾" : "▸"}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{handout.title}</span>
        <button
          type="button"
          data-note-action
          onClick={onExpand}
          aria-label="크게 보기"
          title="크게 보기"
          className="flex size-7 items-center justify-center text-muted hover:text-ink"
        >
          <ExpandGlyph />
        </button>
        <button
          type="button"
          data-note-action
          onClick={onClose}
          aria-label="메모 닫기"
          title="닫기"
          className="flex size-7 items-center justify-center text-base leading-none text-muted hover:text-ink"
        >
          ×
        </button>
      </div>
      {note.open && (
        <div className="thin-scroll max-h-[min(50dvh,420px)] overflow-y-auto">
          {handout.image && (
            <button type="button" onClick={onExpand} className="block w-full bg-wash/60" aria-label="그림 크게 보기">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={handoutImageUrl(logId, handout.id, handout.image.v, true)}
                alt={handout.title}
                className="mx-auto max-h-[220px] w-auto max-w-full object-contain"
              />
            </button>
          )}
          <div className="px-3 py-2.5 text-[13px] leading-[1.75] break-words whitespace-pre-wrap">
            {handout.body ? <LinkedText text={handout.body} /> : <span className="text-muted">설명이 없습니다.</span>}
          </div>
          <HandoutLinks links={handout.links} className="px-3 pb-3" />
        </div>
      )}
    </div>
  );
}

/** 레이어 팝업: 그림을 크게, 그 아래(넓은 화면은 오른쪽)에 제목과 설명 */
function HandoutViewer({
  logId,
  handout,
  onClose,
  onPin,
  onEdit,
  onDeleted,
  onPublished,
}: {
  logId: number;
  handout: Handout | null;
  onClose: () => void;
  onPin: (h: Handout) => void;
  onEdit: (h: Handout) => void;
  onDeleted: (list: Handout[]) => void;
  onPublished: (list: Handout[]) => void;
}) {
  const readOnly = useReadOnly();
  const ref = useRef<HTMLDialogElement>(null);
  const [confirming, setConfirming] = useState<keyof typeof CONFIRMS | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (handout && !dialog.open) {
      dialog.showModal();
      const a = animate(dialog, { opacity: [0, 1], scale: [0.97, 1], duration: 300, ease: "outCubic" });
      return () => {
        a.revert();
      };
    }
    if (!handout && dialog.open) dialog.close();
  }, [handout]);

  async function confirm() {
    if (!handout || !confirming) return;
    const remove = confirming === "delete";
    setBusy(true);
    try {
      // 회원 API 는 DELETE 말고는 JSON 요청만 받는다 (lib/http.ts)
      const res = await fetch(
        `/api/logs/${logId}/handouts/${handout.id}`,
        remove
          ? { method: "DELETE" }
          : {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ published: confirming === "publish" }),
            },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? CONFIRMS[confirming].failed);
      setConfirming(null);
      (remove ? onDeleted : onPublished)(data.handouts);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label={handout?.title ?? "핸드아웃"}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[calc(100dvh-24px)] w-[min(1000px,calc(100vw-24px))] max-w-none overflow-hidden rounded-xl bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/40"
    >
      {handout && (
        <div className="thin-scroll flex max-h-[calc(100dvh-26px)] flex-col overflow-y-auto md:flex-row md:overflow-hidden">
          {handout.image && (
            <div className="flex min-w-0 shrink-0 items-center justify-center bg-wash/60 p-3 md:flex-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={handoutImageUrl(logId, handout.id, handout.image.v)}
                alt={handout.title}
                width={handout.image.width}
                height={handout.image.height}
                className="max-h-[min(60dvh,560px)] w-auto max-w-full object-contain md:max-h-[min(82dvh,880px)]"
              />
            </div>
          )}
          <div
            className={`flex min-h-0 flex-col ${handout.image ? "md:w-[20rem] md:shrink-0" : "w-full"}`}
          >
            <div className="rule-b flex items-start justify-between gap-3 px-5 pt-5 pb-4 [--rule-inset:1.25rem]">
              <div className="min-w-0">
                <p className="text-[11px] text-muted">{handout.published ? "핸드아웃" : "핸드아웃 · 비공개 (나만 보임)"}</p>
                <h2 className="mt-1 text-[16px] font-semibold break-words">{handout.title}</h2>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onPin(handout)}
                  aria-label="메모로 띄우기"
                  title="메모로 띄우기 (채팅과 같이 보기)"
                  className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
                >
                  <PinGlyph />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="닫기"
                  className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            </div>
            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[14px] leading-[1.85] break-words whitespace-pre-wrap">
              {handout.body ? <LinkedText text={handout.body} /> : <span className="text-muted">설명이 없습니다.</span>}
              <HandoutLinks links={handout.links} className="mt-4 whitespace-normal" />
            </div>
            <div className="rule-t flex items-center gap-3 px-5 py-3 [--rule-inset:1.25rem]">
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                {handout.createdByName ? `${handout.createdByName} · ` : ""}
                {formatDateTime(handout.updatedAt)}
              </span>
              {/* 스크립트 사용법은 늘 모두에게 공개된 채로 둔다. 로그 고치기의 Script 칸에서 바꾸거나 지울 때만 바뀐다 */}
              {handout.fixed ? (
                <span className="shrink-0 text-[11px] text-muted">스크립트 사용법</span>
              ) : !readOnly && (
                <>
                  {!handout.published && (
                    <button type="button" onClick={() => setConfirming("publish")} className="text-[12px] font-medium hover:underline">
                      공개
                    </button>
                  )}
                  {handout.published && handout.mine && (
                    <button type="button" onClick={() => setConfirming("hide")} className="text-[12px] text-muted hover:text-ink">
                      숨기기
                    </button>
                  )}
                  <button type="button" onClick={() => onEdit(handout)} className="text-[12px] text-muted hover:text-ink">
                    수정
                  </button>
                  <button type="button" onClick={() => setConfirming("delete")} className="text-[12px] text-danger hover:underline">
                    삭제
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirming !== null}
        {...CONFIRMS[confirming ?? "delete"]}
        pending={busy}
        onConfirm={() => void confirm()}
        onCancel={() => setConfirming(null)}
      />
    </dialog>
  );
}

/** 핸드아웃에 건 링크 카드들 */
function HandoutLinks({ links, className = "" }: { links: BoardLink[]; className?: string }) {
  if (links.length === 0) return null;
  return (
    <ul className={`space-y-2 ${className}`}>
      {links.map((l, i) => (
        <li key={i}>
          <LinkCard url={l.url} label={l.label} />
        </li>
      ))}
    </ul>
  );
}

/** 핸드아웃 팝업의 공개·숨기기·삭제 확인 창 */
const CONFIRMS = {
  publish: {
    title: "핸드아웃을 공개할까요?",
    message: "로그를 보고 있는 사람에게 바로 팝업으로 뜹니다.",
    confirmLabel: "공개",
    pendingLabel: "공개 중…",
    confirmVariant: "solid",
    failed: "공개하지 못했습니다.",
  },
  hide: {
    title: "핸드아웃을 다시 숨길까요?",
    message: "다른 사람에게서 사라지고 나에게만 보입니다. 다시 공개하면 다른 사람에게 또 팝업으로 뜹니다.",
    confirmLabel: "숨기기",
    pendingLabel: "숨기는 중…",
    confirmVariant: "solid",
    failed: "숨기지 못했습니다.",
  },
  delete: {
    title: "핸드아웃을 지울까요?",
    message: "지우면 되돌릴 수 없습니다.",
    confirmLabel: "삭제",
    pendingLabel: "삭제 중…",
    confirmVariant: "danger",
    failed: "지우지 못했습니다.",
  },
} as const;

/** 핸드아웃 올리기 / 고치기 팝업 */
function HandoutForm({
  logId,
  handout,
  onClose,
  onSaved,
}: {
  logId: number;
  handout: Handout | null;
  onClose: () => void;
  onSaved: (list: Handout[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(handout?.title ?? "");
  const [body, setBody] = useState(handout?.body ?? "");
  const [links, setLinks] = useState<BoardLink[]>(handout?.links.length ? handout.links : [{ label: "", url: "" }]);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  // 처음 올릴 때는 숨겨 둔다(올린 사람만 보임). 켜면 저장하자마자 공개
  const [publish, setPublish] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    const a = animate(dialog, { opacity: [0, 1], translateY: [14, 0], duration: 300, ease: "outCubic" });
    return () => {
      a.revert();
    };
  }, []);

  // 고른 그림 미리 보기
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shown = file ? preview : !removeImage && handout?.image ? handoutImageUrl(logId, handout.id, handout.image.v, true) : null;

  async function save() {
    if (busy) return;
    if (!title.trim()) return setError("제목을 쓰세요.");
    if (file && file.size > GALLERY_MAX_MB * 1024 * 1024) return setError(`그림은 ${GALLERY_MAX_MB}MB 이하만 올릴 수 있습니다.`);
    setBusy(true);
    setError(undefined);
    const form = new FormData();
    form.set("title", title);
    form.set("body", body);
    form.set("links", JSON.stringify(links.filter((l) => l.url.trim())));
    if (file) form.set("image", file);
    else if (removeImage) form.set("removeImage", "1");
    if (handout) form.set("handoutId", String(handout.id));
    if (publish) form.set("publish", "1");
    try {
      const res = await saveHandout(logId, form);
      if (res.error || !res.handouts) throw new Error(res.error ?? "저장하지 못했습니다.");
      onSaved(res.handouts);
    } catch (e) {
      setError((e as Error).message === "Failed to fetch" ? "네트워크 오류로 저장하지 못했습니다." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label={handout ? "핸드아웃 수정" : "핸드아웃 올리기"}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-24px)] w-[min(480px,calc(100vw-24px))] rounded-xl bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/30"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex max-h-[calc(100dvh-26px)] flex-col"
      >
        <h2 className="rule-b px-6 pt-5 pb-4 text-[15px] font-semibold [--rule-inset:1.5rem]">
          {handout ? "핸드아웃 수정" : "핸드아웃 올리기"}
        </h2>
        <div className="thin-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <label className="block">
            <FieldLabel>제목</FieldLabel>
            <input
              className="field mt-2"
              value={title}
              maxLength={HANDOUT_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 저택 2층 지도"
              autoFocus
            />
          </label>

          <div>
            <FieldLabel>그림</FieldLabel>
            <div className="mt-2 flex items-start gap-3">
              <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-wash">
                {shown ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={shown} alt="" className="size-full object-cover" />
                ) : (
                  <span className="text-[11px] text-muted">없음</span>
                )}
              </div>
              <div className="flex flex-col items-start gap-2 text-[12px]">
                <label className="btn h-8 cursor-pointer px-3 text-xs">
                  그림 고르기
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setFile(f);
                      if (f) setRemoveImage(false);
                      e.target.value = "";
                    }}
                  />
                </label>
                {(file || (handout?.image && !removeImage)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setPreview(null);
                      if (handout?.image) setRemoveImage(true);
                    }}
                    className="text-muted hover:text-ink"
                  >
                    그림 빼기
                  </button>
                )}
                <span className="text-[11px] text-muted">PNG·JPG·WEBP·GIF, {GALLERY_MAX_MB}MB 이하</span>
              </div>
            </div>
          </div>

          <label className="block">
            <FieldLabel>설명</FieldLabel>
            <textarea
              value={body}
              maxLength={HANDOUT_BODY_MAX}
              onChange={(e) => setBody(e.target.value)}
              rows={7}
              placeholder="자료에 대한 설명, 적힌 글귀 등"
              className="field mt-2 block w-full resize-y py-2 text-[14px] leading-relaxed"
            />
          </label>

          <div>
            <FieldLabel>링크</FieldLabel>
            <LinkFields links={links} onChange={setLinks} max={LOG_LINKS_MAX} />
          </div>
          {!handout?.published && (
            <label className="flex items-start gap-2.5 text-[13px]">
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="mt-[3px]" />
              <span>
                {handout ? "저장하면서 공개" : "바로 공개"}
                <span className="mt-0.5 block text-[11px] text-muted">
                  {publish
                    ? "저장하면 로그를 보고 있는 사람에게 바로 팝업으로 뜹니다."
                    : "공개하기 전까지는 나에게만 보입니다. 나중에 핸드아웃 창에서 공개할 수 있습니다."}
                </span>
              </span>
            </label>
          )}
          {error && <p className="text-[12px] text-danger">{error}</p>}
        </div>
        <div className="rule-t flex justify-end gap-2 px-6 py-4 [--rule-inset:1.5rem]">
          <Button variant="subtle" size="md" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button type="submit" variant="solid" size="md" disabled={busy}>
            {busy ? "저장 중…" : "저장"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** 접힌 종이 모양 */
function PinGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      <path d="M5.5 1.5h5M6.5 1.5v5L4 9.5h8L9.5 6.5v-5M8 9.5v5" />
    </svg>
  );
}

function ExpandGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      <path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" />
    </svg>
  );
}

