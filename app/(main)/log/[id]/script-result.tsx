import { EmojiText } from "@/app/components/emoji-text";
import type { PostScript } from "@/lib/types";

/**
 * "[@키워드]" 가 들어간 글에 붙는 스크립트 대답. 주사위 결과처럼 글 아래에 붙는다.
 * 한 글에서 여러 키워드를 불렀으면 부른 차례대로 쌓고, 숨은 핸드아웃이 공개됐으면 맨 아래에 알린다.
 */
export function ScriptResultView({ script, center }: { script: PostScript; center?: boolean }) {
  const many = script.replies.length > 1;
  return (
    <div className={`mt-3 max-w-[38rem] border-l-2 border-ink py-1 pl-4 ${center ? "mx-auto text-left" : ""}`}>
      <p className="label-caps text-[10px] text-muted">{script.name}</p>
      {script.replies.map((r, i) => (
        <div key={i} className="mt-1">
          {many && (
            <p className="text-[11px] text-muted">
              [@{r.keyword}]{r.fallback && " · 기본 대답"}
            </p>
          )}
          {r.waiting ? (
            // 모두 답해야 넘어가는 키워드에서 아직 기다리는 중: 대답이 아니라 안내이므로 옅게
            <p className="text-[12.5px] text-muted tabular-nums">{r.text}</p>
          ) : (
            <p className="text-[15px] leading-[1.85] whitespace-pre-wrap text-ink">
              <EmojiText text={r.text} />
            </p>
          )}
        </div>
      ))}
      {!many && script.replies[0]?.fallback && <p className="text-[11px] text-muted">기본 대답</p>}
      {script.revealed.length > 0 && (
        <p className="mt-2 text-[12px] text-muted">
          핸드아웃 공개 · {script.revealed.map((t) => `「${t}」`).join(" ")}
        </p>
      )}
    </div>
  );
}
