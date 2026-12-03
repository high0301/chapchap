"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/app/components/button";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { removeOgImage, uploadOgImage } from "./site-actions";

/** 링크 미리보기 이미지 (배포용). 주소를 메신저·SNS 에 올렸을 때 제목·설명과 같이 나오는 그림(og:image). */
export function OgImageSettings({ version: initialVersion }: { version: number | null }) {
  const [version, setVersion] = useState(initialVersion);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function upload(file: File) {
    start(async () => {
      setError(undefined);
      const form = new FormData();
      form.set("image", file);
      const r = await uploadOgImage(form);
      if (r.error) return setError(r.error);
      setVersion(r.version ?? Date.now());
    });
  }

  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Link Preview</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        사이트 주소를 메신저나 SNS 에 올렸을 때 제목·설명과 같이 나오는 그림입니다. 1200×630 으로 가운데를 맞춰 잘립니다.
        올리지 않으면 홈 대표 이미지, 그것도 없으면 홈 화면 아이콘을 씁니다. 메신저는 미리보기를 한동안 저장해 두므로 바꾼 그림은
        늦게 보일 수 있습니다.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-6">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className="flex aspect-[1200/630] w-60 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-wash/70 text-muted transition-colors hover:bg-wash"
          aria-label={`링크 미리보기 이미지 ${version ? "바꾸기" : "올리기"}`}
        >
          {version ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/og-image?v=${version}`} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus aria-hidden className="size-5" />
          )}
        </button>

        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
          <Button size="md" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "올리는 중…" : version ? "다른 그림 올리기" : "그림 올리기"}
          </Button>
          {version && (
            <Button size="md" variant="subtle" disabled={pending} onClick={() => setConfirming(true)}>
              지우기
            </Button>
          )}
        </div>
      </div>

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}

      <ConfirmDialog
        open={confirming}
        title="링크 미리보기 이미지를 지울까요?"
        message="지우면 홈 대표 이미지나 홈 화면 아이콘이 대신 나옵니다."
        confirmLabel="지우기"
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          start(async () => {
            const r = await removeOgImage();
            if (r.error) return setError(r.error);
            setVersion(null);
            setConfirming(false);
          })
        }
      />
    </section>
  );
}
