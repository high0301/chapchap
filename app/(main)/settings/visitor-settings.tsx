"use client";

import { useState, useTransition } from "react";
import { Button } from "@/app/components/button";
import { FieldHint, FieldLabel, FormError, TextField } from "@/app/components/field";
import { menuTarget, MENU_TARGETS, type MenuTarget } from "@/lib/site-settings-shared";
import { VISITOR_CODE_MAX, type VisitorSettings } from "@/lib/visitor-shared";
import { saveVisitor } from "./visitor-actions";

/** 설정 화면에 보여 줄 게시판 (Settings 메뉴 순서) */
export type VisitorSpaceOption = { id: number; kind: MenuTarget; name: string; hidden: boolean };

/**
 * 방문자 설정 (공용). 방문자 코드를 정하면 로그인 화면의 '방문자' 로 들어와 읽기와 이모지 반응만 할 수 있다.
 * 열어 둔 게시판만 보이고(배포용: 같은 종류라도 게시판마다 따로 연다), 갤러리에서 미리보기 필터(가리기)를 건 게시물은 따로 허용해야 보인다.
 */
export function VisitorSettingsForm({ initial, spaces }: { initial: VisitorSettings; spaces: VisitorSpaceOption[] }) {
  const [code, setCode] = useState(initial.code ?? "");
  // 지금 있는 게시판만 (지운 게시판 id 는 버린다)
  const initialIds = initial.spaceIds.filter((id) => spaces.some((s) => s.id === id));
  const [spaceIds, setSpaceIds] = useState<number[]>(initialIds);
  const [showBlurred, setShowBlurred] = useState(initial.showBlurred);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const dirty =
    code.trim() !== (initial.code ?? "") ||
    showBlurred !== initial.showBlurred ||
    spaceIds.length !== initialIds.length ||
    spaceIds.some((id) => !initialIds.includes(id));
  const codeChanged = code.trim() !== (initial.code ?? "") && !!initial.code;

  function toggle(id: number, on: boolean) {
    setSaved(false);
    setSpaceIds((list) => (on ? [...list, id] : list.filter((k) => k !== id)));
  }

  // 같은 종류끼리 묶어서, 종류는 메뉴 종류 순서대로
  const groups = MENU_TARGETS.map((t) => ({ kind: t.key, spaces: spaces.filter((s) => s.kind === t.key) })).filter(
    (g) => g.spaces.length > 0,
  );

  function save() {
    setError(undefined);
    start(async () => {
      const res = await saveVisitor({ code, spaceIds, showBlurred });
      if (res.error) setError(res.error);
      else setSaved(true);
    });
  }

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Visitor</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        방문자 코드를 정해 두면 로그인 화면의 ‘방문자’ 에서 코드를 입력해 들어올 수 있습니다. 회원가입 코드와는 별개이고, 방문자는
        아래에서 연 게시판의 글을 읽고 이모지 반응만 달 수 있습니다. 코드를 바꾸거나 비우면 지금 들어와 있는 방문자는 모두 나가게
        됩니다.
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <div>
          <TextField
            label="방문자 코드"
            hint={code.trim() ? "이 코드를 방문자에게 알려 주세요." : "비워 두면 방문자를 받지 않습니다."}
            value={code}
            maxLength={VISITOR_CODE_MAX}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setSaved(false);
              setCode(e.target.value);
            }}
          />
          {codeChanged && <FieldHint className="text-danger">저장하면 지금 들어와 있는 방문자의 접속이 끊깁니다.</FieldHint>}
        </div>

        <div>
          <FieldLabel>방문자가 볼 수 있는 게시판</FieldLabel>
          <div className="mt-3 flex flex-col gap-3">
            {groups.map((g) => (
              <div key={g.kind} className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
                <span className="w-20 shrink-0 text-[11px] text-muted">{menuTarget(g.kind).label}</span>
                {g.spaces.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={spaceIds.includes(s.id)}
                      onChange={(e) => toggle(s.id, e.target.checked)}
                      className="size-4 accent-ink"
                    />
                    {s.name}
                    {s.hidden && <span className="text-[11px] text-muted">(메뉴에서 숨김)</span>}
                  </label>
                ))}
              </div>
            ))}
          </div>
          <FieldHint>홈은 항상 보입니다. 캐릭터·설정·투두는 회원만 씁니다. 새로 만든 게시판은 여기서 열어 줘야 보입니다.</FieldHint>

          <label className="mt-6 flex w-fit cursor-pointer items-start gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={showBlurred}
              onChange={(e) => {
                setSaved(false);
                setShowBlurred(e.target.checked);
              }}
              className="mt-0.5 size-4 accent-ink"
            />
            <span>
              가린 갤러리 게시물도 보여 주기
              <span className="block text-[11px] text-muted">
                미리보기 필터를 건 게시물입니다. 끄면 방문자에게는 갤러리와 로그 어디에서도 보이지 않습니다.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div className="mt-8 flex items-center gap-4">
        <Button variant="solid" size="md" onClick={save} disabled={pending || !dirty}>
          {pending ? "저장 중…" : "저장"}
        </Button>
        {saved && !dirty && <span className="text-xs text-muted">저장했습니다.</span>}
        <FormError>{error}</FormError>
      </div>
    </section>
  );
}
