"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { FieldHint } from "@/app/components/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MENU_LABEL_MAX, MENU_TARGETS, menuTarget, type MenuTarget } from "@/lib/site-settings-shared";
import { createSpace, deleteSpace, removeMenuIcon, saveSpaces, uploadMenuIcon } from "./space-actions";

type Row = { id: number; kind: MenuTarget; label: string };
type SpaceInfo = Row & { hidden: boolean; count: number };

/** 종류 이름의 앞부분 (예: "갤러리 (이미지)" → "갤러리") */
const kindShort = (k: MenuTarget) => menuTarget(k).name.split(" ")[0];

/**
 * 사이드바 메뉴 = 게시판 목록 (배포용).
 * 메뉴에 보일 게시판의 이름·순서(끌어서)를 정하고, 같은 종류의 게시판도 여러 개 만들 수 있다.
 * 메뉴에서 빼면 숨기기만 하고 글은 남는다. 비어 있는 게시판만 종류를 바꾸거나 아주 지울 수 있다.
 */
/** icons: 게시판 id → 메뉴 아이콘 버전 (올린 것만) */
export function MenuSettings({ spaces, icons: initialIcons }: { spaces: SpaceInfo[]; icons: Record<number, number> }) {
  const [icons, setIcons] = useState(initialIcons);
  const iconInput = useRef<HTMLInputElement>(null);
  // 아이콘을 올릴 게시판 (파일 고르기 창이 닫힌 뒤 읽는다)
  const iconFor = useRef<number | null>(null);
  const [all, setAll] = useState(spaces);
  const [rows, setRows] = useState<Row[]>(() =>
    spaces.filter((s) => !s.hidden).map(({ id, kind, label }) => ({ id, kind, label })),
  );
  const [saved, setSaved] = useState(() => JSON.stringify(rows));
  const [message, setMessage] = useState<{ ok?: boolean; text: string }>();
  const [pending, start] = useTransition();
  const [newKind, setNewKind] = useState<MenuTarget>("board");
  const [deleting, setDeleting] = useState<SpaceInfo | null>(null);

  const countOf = (id: number) => all.find((s) => s.id === id)?.count ?? 0;
  const shown = new Set(rows.map((r) => r.id));
  const hidden = all.filter((s) => !shown.has(s.id));
  const dirty = JSON.stringify(rows) !== saved;

  const say = (m?: { ok?: boolean; text: string }) => setMessage(m);
  const patch = (i: number, p: Partial<Row>) => {
    say();
    setRows((list) => list.map((r, j) => (j === i ? { ...r, ...p } : r)));
  };
  const move = (i: number, d: -1 | 1) => {
    say();
    setRows((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  };

  // ---------- 끌어서 순서 바꾸기 (마우스·터치 모두: pointer 이벤트) ----------
  const listRef = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  useEffect(() => {
    if (dragging === null) return;
    const onMove = (e: PointerEvent) => {
      const els = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
      if (!els.length) return;
      // 포인터가 어느 줄의 가운데를 넘었는지로 들어갈 자리를 정한다
      let to = els.length - 1;
      for (let k = 0; k < els.length; k++) {
        const r = els[k].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) {
          to = k;
          break;
        }
      }
      setRows((list) => {
        const from = list.findIndex((r) => r.id === dragging);
        if (from === -1 || from === to) return list;
        const next = [...list];
        const [it] = next.splice(from, 1);
        next.splice(to, 0, it);
        return next;
      });
    };
    const onUp = () => setDragging(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragging]);

  // 종류를 바꿀 때 이름이 그 종류의 기본 이름이었으면 새 종류의 기본 이름으로 같이 바꾼다
  const changeKind = (i: number, kind: MenuTarget) => {
    const r = rows[i];
    patch(i, { kind, label: r.label === menuTarget(r.kind).label ? menuTarget(kind).label : r.label });
  };

  function save() {
    start(async () => {
      const next = rows.map((r) => ({ ...r, label: r.label.trim() }));
      const res = await saveSpaces(next);
      if (res.error) return say({ text: res.error });
      setRows(next);
      setSaved(JSON.stringify(next));
      setAll((list) =>
        list.map((s) => {
          const r = next.find((x) => x.id === s.id);
          return r ? { ...s, ...r, hidden: false } : { ...s, hidden: true };
        }),
      );
      say({ ok: true, text: "저장했습니다. 사이드바에 바로 반영됩니다." });
    });
  }

  function addNew() {
    start(async () => {
      const res = await createSpace(newKind, menuTarget(newKind).label);
      if (res.error || !res.space) return say({ text: res.error ?? "만들지 못했습니다." });
      const s = res.space;
      const row = { id: s.id, kind: s.kind, label: s.label };
      setAll((list) => [...list, { ...row, hidden: false, count: 0 }]);
      // 새 게시판은 이미 메뉴 끝에 저장돼 있다. 지금 고치던 내용은 그대로 둔다.
      setRows((list) => [...list, row]);
      setSaved((prev) => JSON.stringify([...(JSON.parse(prev) as Row[]), row]));
      say({ ok: true, text: `${kindShort(s.kind)} 게시판을 만들었습니다. 이름을 바꾸고 저장하세요.` });
    });
  }

  // 아이콘은 메뉴 저장과 따로 바로 올리고 지운다
  function pickIcon(id: number) {
    iconFor.current = id;
    iconInput.current?.click();
  }
  function uploadIcon(file: File) {
    const id = iconFor.current;
    if (id === null) return;
    start(async () => {
      const form = new FormData();
      form.set("id", String(id));
      form.set("icon", file);
      const res = await uploadMenuIcon(form);
      if (res.error || !res.version) return say({ text: res.error ?? "올리지 못했습니다." });
      setIcons((m) => ({ ...m, [id]: res.version! }));
      say({ ok: true, text: "아이콘을 올렸습니다. 테마 세부 편집에서 메뉴를 아이콘으로 고르면 보입니다." });
    });
  }
  function dropIcon(id: number) {
    start(async () => {
      const res = await removeMenuIcon(id);
      if (res.error) return say({ text: res.error });
      setIcons(({ ...m }) => {
        delete m[id];
        return m;
      });
      say({ ok: true, text: "아이콘을 지웠습니다." });
    });
  }

  function remove(s: SpaceInfo) {
    start(async () => {
      const res = await deleteSpace(s.id);
      setDeleting(null);
      if (res.error) return say({ text: res.error });
      setAll((list) => list.filter((x) => x.id !== s.id));
      setRows((list) => list.filter((x) => x.id !== s.id));
      setSaved((prev) => JSON.stringify((JSON.parse(prev) as Row[]).filter((x) => x.id !== s.id)));
      say({ ok: true, text: "게시판을 지웠습니다." });
    });
  }

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Menu</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        사이드바 메뉴에 보일 게시판과 이름, 순서를 정합니다. 왼쪽 손잡이를 끌어서 순서를 바꿉니다. 같은 종류의 게시판도 여러 개
        만들 수 있고, 게시판마다 글·카테고리·태그가 따로 모입니다.
      </p>

      <ul ref={listRef} className={cn("mt-6 flex flex-col gap-2", dragging !== null && "select-none")}>
        {rows.map((r, i) => {
          const count = countOf(r.id);
          return (
            <li
              key={r.id}
              data-row
              className={cn(
                "box-soft flex flex-wrap items-center gap-2 bg-paper p-2 pl-1 transition-[box-shadow,transform] sm:flex-nowrap",
                dragging === r.id && "relative z-10 scale-[1.01] shadow-lg ring-2 ring-ring/30",
              )}
            >
              {/* 손잡이를 누른 채 위아래로 끌면 순서가 바뀐다 */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  say();
                  setDragging(r.id);
                }}
                aria-label={`${i + 1}번 메뉴 끌어서 옮기기`}
                title="끌어서 순서 바꾸기"
                className={cn(
                  "flex h-9 w-6 shrink-0 touch-none items-center justify-center rounded-md text-muted hover:bg-wash hover:text-ink",
                  dragging === r.id ? "cursor-grabbing" : "cursor-grab",
                )}
              >
                <GripVertical aria-hidden className="size-4" />
              </button>
              <span className="w-4 shrink-0 text-center text-xs text-muted tabular-nums">{i + 1}</span>
              <span className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => pickIcon(r.id)}
                  disabled={pending}
                  aria-label={`${i + 1}번 메뉴 아이콘 ${icons[r.id] ? "바꾸기" : "올리기"}`}
                  title={icons[r.id] ? "아이콘 바꾸기" : "아이콘 올리기 (SVG·PNG 등)"}
                  className="flex size-9 items-center justify-center rounded-md bg-wash text-muted transition-colors hover:bg-line-soft hover:text-ink"
                >
                  {icons[r.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/menu-icon/${r.id}?v=${icons[r.id]}`} alt="" className="size-5 object-contain" />
                  ) : (
                    <ImagePlus aria-hidden className="size-4" />
                  )}
                </button>
                {icons[r.id] && (
                  <button
                    type="button"
                    onClick={() => dropIcon(r.id)}
                    disabled={pending}
                    aria-label={`${i + 1}번 메뉴 아이콘 지우기`}
                    title="아이콘 지우기"
                    className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-ink text-paper"
                  >
                    <X aria-hidden className="size-3" />
                  </button>
                )}
              </span>
              <Input
                value={r.label}
                onChange={(e) => patch(i, { label: e.target.value })}
                maxLength={MENU_LABEL_MAX}
                placeholder={menuTarget(r.kind).label}
                aria-label={`${i + 1}번 메뉴 이름`}
                className="h-9 min-w-0 flex-1 basis-40"
              />
              <select
                value={r.kind}
                onChange={(e) => changeKind(i, e.target.value as MenuTarget)}
                disabled={count > 0}
                title={count > 0 ? "글이 있는 게시판은 종류를 바꿀 수 없습니다" : undefined}
                aria-label={`${i + 1}번 게시판 종류`}
                className="h-9 min-w-0 flex-1 basis-48 cursor-pointer rounded-md bg-wash px-3 text-sm transition-colors hover:bg-line-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default disabled:hover:bg-wash"
              >
                {MENU_TARGETS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </select>
              <span className="w-14 shrink-0 text-right text-[11px] text-muted tabular-nums" title="담긴 글 수">
                {count > 0 ? `글 ${count}` : "비어 있음"}
              </span>
              <div className="ml-auto flex shrink-0 items-center">
                <IconButton label="위로" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton label="아래로" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="size-4" />
                </IconButton>
                <IconButton
                  label="메뉴에서 숨기기"
                  disabled={rows.length === 1}
                  onClick={() => {
                    say();
                    setRows((list) => list.filter((x) => x.id !== r.id));
                  }}
                >
                  <EyeOff className="size-4" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>

      {hidden.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">숨긴 게시판</span>
          {hidden.map((s) => (
            <span key={s.id} className="chip flex items-center gap-0.5 py-0.5 pr-0.5 pl-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  say();
                  setRows((list) => [...list, { id: s.id, kind: s.kind, label: s.label }]);
                }}
                className="flex items-center gap-1 rounded-full px-1.5 py-0.5"
                title="메뉴에 다시 넣기"
              >
                <Plus aria-hidden className="size-3" />
                {s.label || menuTarget(s.kind).label}
                <span className="text-muted">· {kindShort(s.kind)}</span>
              </button>
              {s.count === 0 && (
                <button
                  type="button"
                  onClick={() => setDeleting(s)}
                  aria-label={`${s.label || menuTarget(s.kind).label} 게시판 지우기`}
                  title="빈 게시판 지우기"
                  className="flex size-6 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-danger"
                >
                  <Trash2 aria-hidden className="size-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      <input
        ref={iconInput}
        type="file"
        accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) uploadIcon(file);
        }}
      />
      <FieldHint className="mt-3">
        메뉴 이름 왼쪽 칸에 아이콘(SVG·PNG·JPG·WEBP·GIF, 512KB 까지)을 올리면, Settings → 테마 세부 편집에서 메뉴를 아이콘으로
        보이게 할 수 있습니다. 아이콘은 바로 저장됩니다.
      </FieldHint>
      <FieldHint className="mt-1">
        숨긴 게시판의 글은 그대로 남습니다. 글이 없는 게시판은 숨긴 뒤 휴지통 버튼으로 아주 지울 수 있습니다.
      </FieldHint>

      {/* 새 게시판 */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <select
          value={newKind}
          onChange={(e) => setNewKind(e.target.value as MenuTarget)}
          aria-label="새 게시판 종류"
          className="h-9 cursor-pointer rounded-md bg-wash px-3 text-sm transition-colors hover:bg-line-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {MENU_TARGETS.map((t) => (
            <option key={t.key} value={t.key}>
              {t.name}
            </option>
          ))}
        </select>
        <Button size="md" onClick={addNew} disabled={pending} className="gap-1">
          <Plus aria-hidden className="size-4" />
          게시판 추가
        </Button>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Button variant="solid" size="md" onClick={save} disabled={pending || !dirty}>
          {pending ? "저장 중…" : "저장"}
        </Button>
        {dirty && (
          <Button variant="subtle" size="md" onClick={() => setRows(JSON.parse(saved) as Row[])} disabled={pending}>
            되돌리기
          </Button>
        )}
        {message && (
          <p role="status" className={cn("text-xs", message.ok ? "text-muted" : "text-danger")}>
            {message.text}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title="빈 게시판을 지울까요?"
        message={deleting ? `"${deleting.label || menuTarget(deleting.kind).label}" 게시판을 아주 지웁니다.` : undefined}
        confirmLabel="지우기"
        pending={pending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
      />
    </section>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}
