import { AVATAR_SIZES, type CharacterRef } from "@/lib/types";
import { cn } from "@/lib/utils";

/** 필요한 픽셀 수 이상인 가장 작은 서버 크기 */
function pickSize(px: number) {
  return AVATAR_SIZES.find((s) => s >= px) ?? AVATAR_SIZES[AVATAR_SIZES.length - 1];
}

/** 서버가 표시 크기에 맞춰 줄인 URL. (업로드 전 미리보기 blob: 주소는 그대로) */
function sized(url: string, px: number) {
  if (!url.startsWith("/api/characters/")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}s=${pickSize(px)}`;
}

/** 캐릭터 프로필 이미지. 이미지가 없으면 이름 첫 글자. */
export function Avatar({
  character,
  size = 44,
  className = "",
}: {
  character: Pick<CharacterRef, "name" | "avatarUrl">;
  size?: number;
  className?: string;
}) {
  const url = character.avatarUrl;
  const inner = size - 2; // 1px 테두리 안쪽
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-paper shadow-sm", className)}
      style={{ width: size, height: size }}
    >
      {url ? (
        // 인증이 필요한 같은 출처 이미지라 next/image 최적화 대신 서버에서 크기별로 줄여 받는다.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={sized(url, inner * 2)}
          srcSet={
            url.startsWith("/api/characters/")
              ? `${sized(url, inner)} 1x, ${sized(url, inner * 2)} 2x, ${sized(url, inner * 3)} 3x`
              : undefined
          }
          width={inner}
          height={inner}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="text-muted" style={{ fontSize: Math.max(10, size * 0.38) }} aria-hidden>
          {character.name.slice(0, 1)}
        </span>
      )}
      <span className="sr-only">{character.name}</span>
    </span>
  );
}
