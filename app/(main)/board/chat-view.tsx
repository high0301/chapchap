import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { ChatItem, ChatSpeaker } from "@/lib/chat-parse";
import { LinkedText } from "@/app/components/linked-text";

/**
 * 파싱한 대화를 좌우 말풍선으로 그린다. 상태가 없어서 서버 페이지와 작성 중 미리보기에서 같이 쓴다.
 * 같은 사람이 이어 말하면 이름은 처음에만, 시간은 같은 시간대의 마지막 말풍선에만 붙인다.
 * 글 속 주소와 [글자](주소) 는 링크로 그린다. 줄마다 data-chat-item 에 순서를 달고, overlay 로 그 줄 위에 메모 핀 등을 얹을 수 있다.
 */
export function ChatView({
  items,
  speakers,
  className,
  overlay,
}: {
  items: ChatItem[];
  speakers: ChatSpeaker[];
  className?: string;
  overlay?: (index: number) => ReactNode;
}) {
  const byName = new Map(speakers.map((s) => [s.name, s]));
  return (
    <div className={cx("flex flex-col", className)}>
      {items.map((it, i) => {
        if (it.type === "date") {
          return (
            <div key={i} data-chat-item={i} className="relative my-6 flex items-center gap-3 text-[11px] text-muted first:mt-0">
              <span className="h-px flex-1 bg-line-soft" />
              <span className="tabular-nums">{it.text}</span>
              <span className="h-px flex-1 bg-line-soft" />
              {overlay?.(i)}
            </div>
          );
        }
        if (!it.speaker) {
          return (
            <div key={i} data-chat-item={i} className="relative my-4">
              <p className="mx-auto max-w-[34rem] text-center text-sm leading-relaxed whitespace-pre-wrap text-ink-soft"><LinkedText text={it.body} /></p>
              {overlay?.(i)}
            </div>
          );
        }
        const prev = items[i - 1];
        const next = items[i + 1];
        const first = !(prev?.type === "msg" && prev.speaker === it.speaker);
        const showTime = it.time && !(next?.type === "msg" && next.speaker === it.speaker && next.time === it.time);
        const sp = byName.get(it.speaker);
        const right = sp?.side === "right";
        return (
          <div
            key={i}
            data-chat-item={i}
            className={cx("relative flex flex-col", right ? "items-end" : "items-start", first ? "mt-4 first:mt-0" : "mt-1")}
          >
            {first && <span className="mb-1.5 px-0.5 text-xs text-muted">{sp?.label ?? it.speaker}</span>}
            <div className={cx("flex max-w-[85%] items-end gap-2 md:max-w-[70%]", right && "flex-row-reverse")}>
              <p
                className={cx(
                  // 배포용: Settings 의 둥근/각진 모서리(--theme-radius)를 따른다. 묶음 첫 말풍선은 말하는 쪽 위 모서리만 덜 둥글게.
                  "min-w-0 rounded-[calc(var(--theme-radius)*1.6)] px-3.5 py-2 text-[14.5px] leading-relaxed whitespace-pre-wrap",
                  first && (right ? "rounded-tr-[calc(var(--theme-radius)*0.4)]" : "rounded-tl-[calc(var(--theme-radius)*0.4)]"),
                  right ? "bg-ink text-paper" : "bg-wash text-ink",
                )}
              >
                <LinkedText text={it.body} />
              </p>
              {showTime && <span className="shrink-0 pb-0.5 text-[10.5px] whitespace-nowrap text-muted tabular-nums">{it.time}</span>}
            </div>
            {overlay?.(i)}
          </div>
        );
      })}
    </div>
  );
}
