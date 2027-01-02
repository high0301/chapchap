"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { THUMB_FIELD, THUMB_MAX_MB, thumbUrl } from "@/lib/list-type";
import { FieldHint, FieldLabel, FormError } from "./field";

/** 섬네일 리스트인 게시판의 글쓰기/수정 폼에 놓는 섬네일 칸 (필수). current 는 이미 올린 섬네일 id */
export function ThumbField({ current, className }: { current: number | null; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const picked = useRef<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  /** 고른 파일을 입력칸에 다시 넣는다 */
  const restore = () => {
    if (!input.current) return;
    const files = new DataTransfer();
    if (picked.current) files.items.add(picked.current);
    input.current.files = files.files;
  };

  // 저장이 실패하면 React 가 폼을 비워 고른 파일이 사라진다. 미리보기와 어긋나지 않게 다시 넣는다.
  useEffect(() => {
    const form = input.current?.form;
    const onReset = () => setTimeout(restore);
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, []);

  const src = preview ?? (current !== null ? thumbUrl(current) : null);
  return (
    <div className={className}>
      <FieldLabel>섬네일 (필수)</FieldLabel>
      <label
        className={cx(
          "relative mt-2 flex aspect-[4/3] w-40 cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-wash transition-colors hover:bg-line-soft",
          "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink",
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="고른 섬네일" className="size-full object-cover" />
        ) : (
          <span className="text-xs text-muted">+ 이미지</span>
        )}
        <input
          ref={input}
          type="file"
          name={THUMB_FIELD}
          required={current === null}
          aria-label="섬네일 이미지"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // 고르기를 취소했거나 너무 크면 앞서 고른 것을 그대로 둔다
            if (!file) return restore();
            if (file.size > THUMB_MAX_MB * 1024 * 1024) {
              setError(`섬네일은 ${THUMB_MAX_MB}MB 이하만 올릴 수 있습니다.`);
              return restore();
            }
            setError(undefined);
            picked.current = file;
            setPreview(URL.createObjectURL(file));
          }}
        />
      </label>
      <FieldHint>목록에 보이는 이미지 · {THUMB_MAX_MB}MB</FieldHint>
      <FormError className="mt-1">{error}</FormError>
    </div>
  );
}
