import "server-only";
import type { Sql, TransactionSql } from "postgres";
import { sql } from "./db";
import { customEmojiIdOf, type ReactionKey } from "./types";

// 이모지 반응. 아카이브·문서·로그·갤러리가 같은 reactions 테이블을 쓰고, 대상마다 채우는 칸이 다르다.
// 기본 반응은 emoji 칸에, 커스텀 이모지는 custom_emoji_id 칸에 들어가고 키는 "c:<id>" 로 주고받는다.

export type ReactionColumn =
  | "board_comment_id"
  | "board_memo_id"
  | "board_memo_comment_id"
  | "document_memo_id"
  | "document_memo_comment_id"
  | "bookmark_note_id"
  | "gallery_image_id";

/** 대상 하나에 달린 반응 목록(누른 순서)을 json 배열로. alias 는 바깥 쿼리에서 그 대상 테이블의 별칭. */
export const reactionsOf = (column: ReactionColumn, alias: string) => sql`
  coalesce((
    select json_agg(json_build_object(
      'key', coalesce(r.emoji, 'c:' || r.custom_emoji_id), 'userId', coalesce(r.user_id, -r.visitor_id),
      'userName', case when r.visitor_id is not null then '방문자' else ru.display_name end, 'emojiName', ce.name
    ) order by r.id)
    from reactions r
    left join users ru on ru.id = r.user_id
    left join custom_emojis ce on ce.id = r.custom_emoji_id
    where r.${sql(column)} = ${sql(alias)}.id
  ), '[]'::json)`;

/**
 * 같은 반응이 있으면 빼고, 없으면 단다. 대상이 맞는지는 부르는 쪽에서 확인한다. 없는 커스텀 이모지는 무시한다.
 * actorId 는 Viewer.actorId: 양수면 회원(user_id), 음수면 방문자(-visitor_id).
 */
export async function toggleReaction(
  db: Sql | TransactionSql,
  actorId: number,
  column: ReactionColumn,
  targetId: number,
  key: ReactionKey,
) {
  const customId = customEmojiIdOf(key);
  const actor = actorId > 0 ? "user_id" : "visitor_id";
  const who = Math.abs(actorId);
  const removed = customId
    ? await db`
        delete from reactions where ${db(column)} = ${targetId} and ${db(actor)} = ${who} and custom_emoji_id = ${customId}`
    : await db`
        delete from reactions where ${db(column)} = ${targetId} and ${db(actor)} = ${who} and emoji = ${key}`;
  if (removed.count > 0) return;
  if (customId) {
    await db`
      insert into reactions (${db(column)}, ${db(actor)}, custom_emoji_id)
      select ${targetId}, ${who}, id from custom_emojis where id = ${customId}
      on conflict do nothing`;
  } else {
    await db`
      insert into reactions (${db(column)}, ${db(actor)}, emoji) values (${targetId}, ${who}, ${key})
      on conflict do nothing`;
  }
}
