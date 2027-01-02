"use client";

import { ThumbList, ThumbRow } from "@/app/components/thumb-list";
import { playPageFlip } from "@/lib/sfx";
import { formatLogDate } from "@/lib/time";
import type { ThumbColsState } from "@/lib/thumb-cols";
import type { LogCard } from "@/lib/types";

/** 섬네일 리스트 타입의 로그 목록. 메모 수는 책갈피에 단 메모(bookmark_notes) 수다. */
export function LogThumbList({ state, logs }: { state: ThumbColsState; logs: LogCard[] }) {
  return (
    <ThumbList state={state}>
      {logs.map((log) => (
        <ThumbRow
          key={log.id}
          href={`/log/${log.id}`}
          onClick={() => void playPageFlip()}
          item={{ ...log, date: formatLogDate(log.logDate), memoCount: log.noteCount }}
        />
      ))}
    </ThumbList>
  );
}
