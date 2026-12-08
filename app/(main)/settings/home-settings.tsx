"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/app/components/button";
import { Spinner } from "@/app/components/spinner";
import { FieldHint, FieldLabel } from "@/app/components/field";
import { cn } from "@/lib/utils";
import {
  BG_SCOPES,
  blockAssetKey,
  resizeGrid,
  defaultPageBg,
  HOME_LAYOUTS,
  PAGE_BGS,
  pageBgAssetKey,
  type HomeDesign,
  type PageBg,
} from "@/lib/home-design";
import { HomeGridEditor } from "./home-grid-editor";
import { removeHomeImage, saveHome, uploadHomeImage } from "./site-actions";

/** home_bg·home_image, 또는 페이지별 배경 page_bg_<페이지 키> */
type ImageKey = string;
/** 페이지별 배경을 고를 페이지 (키: lib/home-design.ts pageBgKey) */
export type BgPage = { key: string; label: string };

/** 홈 화면 꾸미기 (배포용): 레이아웃, 배경·대표 이미지, 카드 그리드 */
export function HomeSettings({
  initial,
  bgVersion,
  imageVersion,
  mainText,
  pages,
  pageBgVersions,
}: {
  initial: HomeDesign;
  /** 메인 카드 미리보기용 (Settings → Site 의 값) */
  mainText: { name: string; text: string; since: string | null };
  bgVersion: number | null;
  imageVersion: number | null;
  pages: BgPage[];
  /** 페이지별로 따로 올린 배경 이미지 버전 (키: 페이지 키) */
  pageBgVersions: Record<string, number>;
}) {
  const [design, setDesign] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [versions, setVersions] = useState<Record<ImageKey, number | null>>(() => ({
    home_bg: bgVersion,
    home_image: imageVersion,
    ...Object.fromEntries(Object.entries(pageBgVersions).map(([k, v]) => [pageBgAssetKey(k), v])),
  }));
  const imageSrc = (key: ImageKey) => (versions[key] ? `/site-asset/${key}?v=${versions[key]}` : null);
  const [message, setMessage] = useState<{ ok?: boolean; text: string }>();
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(design) !== saved;

  const set = (p: Partial<HomeDesign>) => {
    setMessage(undefined);
    setDesign((d) => ({ ...d, ...p }));
  };
  function save() {
    start(async () => {
      const res = await saveHome(design);
      if (res.error) return setMessage({ text: res.error });
      setSaved(JSON.stringify(design));
      setMessage({ ok: true, text: "저장했습니다. 홈에 바로 반영됩니다." });
    });
  }

  function upload(key: ImageKey, file: File) {
    start(async () => {
      setMessage(undefined);
      const form = new FormData();
      form.set("key", key);
      form.set("image", file);
      const res = await uploadHomeImage(form);
      if (res.error) return setMessage({ text: res.error });
      setVersions((v) => ({ ...v, [key]: res.version ?? Date.now() }));
      setMessage({ ok: true, text: "이미지를 올렸습니다." });
    });
  }

  /** 카드 이미지: 올린 시각(버전)을 돌려줘서 카드에 붙인다. 카드 배치와 함께 저장해야 홈에 보인다. */
  async function uploadBlockImage(blockId: string, file: File): Promise<number | null> {
    setMessage(undefined);
    const form = new FormData();
    form.set("key", blockAssetKey(blockId));
    form.set("image", file);
    const res = await uploadHomeImage(form);
    if (res.error) {
      setMessage({ text: res.error });
      return null;
    }
    setMessage({ ok: true, text: "이미지를 올렸습니다. 저장하면 홈에 보입니다." });
    return res.version ?? Date.now();
  }

  function remove(key: ImageKey) {
    start(async () => {
      const res = await removeHomeImage(key);
      if (res.error) return setMessage({ text: res.error });
      setVersions((v) => ({ ...v, [key]: null }));
    });
  }

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Home</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        홈 화면의 배치와 배경, 대표 이미지, 아래에 놓을 카드를 정합니다. 대제목·문구·시작일은 위의 Site 에서 정합니다.
      </p>

      {/* 레이아웃 */}
      <div className="mt-8">
        <FieldLabel>메인 카드 모양</FieldLabel>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {HOME_LAYOUTS.map((l) => (
            <button
              key={l.key}
              type="button"
              aria-pressed={design.layout === l.key}
              onClick={() => set({ layout: l.key })}
              className={cn(
                "box-soft rounded-xl bg-paper p-3 text-left transition-shadow",
                design.layout === l.key ? "ring-2 ring-ink" : "hover:ring-2 hover:ring-line-soft",
              )}
            >
              <p className="text-sm font-medium">{l.name}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{l.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* 이미지 */}
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <ImagePicker
          label="배경 이미지"
          hint="아래 적용 범위에 따라 흐리게 깔립니다. 가로로 넓은 사진이 잘 어울립니다."
          src={versions.home_bg ? `/site-asset/home_bg?v=${versions.home_bg}` : null}
          pending={pending}
          onPick={(f) => upload("home_bg", f)}
          onRemove={() => remove("home_bg")}
        />
        <ImagePicker
          label="대표 이미지"
          hint="레이아웃에 맞춰 카드 위·오른쪽·옆에 놓입니다."
          src={versions.home_image ? `/site-asset/home_image?v=${versions.home_image}` : null}
          pending={pending}
          onPick={(f) => upload("home_image", f)}
          onRemove={() => remove("home_image")}
        />
      </div>

      {/* 배경 적용 범위 */}
      <div className="mt-8">
        <FieldLabel>배경 적용 범위</FieldLabel>
        <div role="radiogroup" aria-label="배경 적용 범위" className="mt-3 grid gap-3 sm:grid-cols-3">
          {BG_SCOPES.map((b) => (
            <button
              key={b.key}
              type="button"
              role="radio"
              aria-checked={design.bgScope === b.key}
              onClick={() => set({ bgScope: b.key })}
              className={cn(
                "box-soft rounded-xl bg-paper p-3 text-left transition-shadow",
                design.bgScope === b.key ? "ring-2 ring-ink" : "hover:ring-2 hover:ring-line-soft",
              )}
            >
              <p className="text-sm font-medium">{b.name}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{b.desc}</p>
            </button>
          ))}
        </div>
        {design.bgScope !== "pages" && !versions.home_bg && (
          <FieldHint>배경 이미지를 올려야 보입니다.</FieldHint>
        )}
      </div>

      {design.bgScope === "pages" && (
        <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
          {pages.map((p) => {
            const bg = design.bgPages[p.key] ?? defaultPageBg(p.key);
            const assetKey = pageBgAssetKey(p.key);
            return (
              <li key={p.key} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
                <span className="min-w-0 flex-1 truncate text-sm">{p.label}</span>
                <PageBgChoice
                  label={p.label}
                  value={bg}
                  onChange={(v) => set({ bgPages: { ...design.bgPages, [p.key]: v } })}
                />
                {bg === "common" && !versions.home_bg && <span className="w-full text-xs text-muted">위의 배경 이미지를 올려야 보입니다.</span>}
                {bg === "own" && (
                  <div className="w-full">
                    <ImagePicker
                      label={`${p.label} 배경`}
                      hint="이 페이지에만 깔립니다. 흐림·가리기는 아래 값을 같이 씁니다."
                      src={imageSrc(assetKey)}
                      pending={pending}
                      onPick={(f) => upload(assetKey, f)}
                      onRemove={() => remove(assetKey)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasAnyBg(design, versions) && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <Slider label="배경 흐림" value={design.bgBlur} min={0} max={24} unit="px" onChange={(v) => set({ bgBlur: v })} />
          <Slider
            label="배경 가리기"
            hint="높을수록 바탕색이 덮여 글이 또렷합니다."
            value={design.bgDim}
            min={0}
            max={90}
            unit="%"
            onChange={(v) => set({ bgDim: v })}
          />
        </div>
      )}

      {/* 카드 그리드 */}
      <HomeGridEditor
        blocks={design.blocks}
        cols={design.gridCols}
        onColsChange={(gridCols) => set({ gridCols, blocks: resizeGrid(design.blocks, gridCols) })}
        main={{
          ...mainText,
          layout: design.layout,
          image: versions.home_image ? `/site-asset/home_image?v=${versions.home_image}` : null,
        }}
        onChange={(blocks) => set({ blocks })}
        onUpload={uploadBlockImage}
        pending={pending}
      />

      <div className="mt-8 flex items-center gap-3">
        <Button variant="solid" size="md" onClick={save} disabled={pending || !dirty}>
          {pending ? "저장 중…" : "저장"}
        </Button>
        {dirty && (
          <Button variant="subtle" size="md" onClick={() => setDesign(JSON.parse(saved) as HomeDesign)} disabled={pending}>
            되돌리기
          </Button>
        )}
        {message && (
          <p role="status" className={cn("text-xs", message.ok ? "text-muted" : "text-danger")}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}

function ImagePicker({
  label,
  hint,
  src,
  pending,
  onPick,
  onRemove,
}: {
  label: string;
  hint: string;
  src: string | null;
  pending: boolean;
  onPick: (f: File) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(false);
  if (picked && !pending) setPicked(false);
  const uploading = picked && pending;
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className="relative flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-wash/70 text-muted transition-colors hover:bg-wash"
          aria-label={`${label} ${src ? "바꾸기" : "올리기"}`}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus aria-hidden className="size-5" />
          )}
          {uploading && (
            <span className="absolute inset-0 flex items-center justify-center bg-paper/60">
              <Spinner className="size-5" />
            </span>
          )}
        </button>
        <div className="flex flex-col gap-1.5">
          <Button size="sm" disabled={pending} onClick={() => input.current?.click()}>
            {uploading ? "올리는 중…" : src ? "바꾸기" : "올리기"}
          </Button>
          {src && (
            <Button size="sm" variant="subtle" disabled={pending} onClick={onRemove}>
              지우기
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setPicked(true);
            onPick(f);
          }}
        />
      </div>
      <FieldHint>{hint}</FieldHint>
    </div>
  );
}

function Slider({
  label,
  hint,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <FieldLabel>{label}</FieldLabel>
        <span className="text-xs text-muted tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 w-full accent-[var(--color-ink)]"
      />
      {hint && <FieldHint>{hint}</FieldHint>}
    </label>
  );
}

/** 배경 이미지를 하나라도 쓸 수 있으면 흐림·가리기 값을 보여 준다 */
function hasAnyBg(design: HomeDesign, versions: Record<string, number | null>) {
  if (versions.home_bg) return true;
  return design.bgScope === "pages" && Object.entries(design.bgPages).some(([k, v]) => v === "own" && versions[pageBgAssetKey(k)]);
}

function PageBgChoice({ label, value, onChange }: { label: string; value: PageBg; onChange: (v: PageBg) => void }) {
  return (
    <div role="radiogroup" aria-label={`${label} 배경`} className="flex shrink-0 rounded-lg bg-wash/70 p-0.5">
      {PAGE_BGS.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs transition-colors",
            value === o.key ? "bg-paper font-medium text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
