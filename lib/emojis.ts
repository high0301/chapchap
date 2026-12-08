import "server-only";
import { sql } from "./db";
import type { CustomEmoji } from "./types";

/** 모든 커스텀 이모지. 분류, 이름 순. */
export function listCustomEmojis() {
  return sql<CustomEmoji[]>`
    select e.id, e.name, e.category, e.big, e.created_by as "createdBy", u.display_name as "createdByName"
    from custom_emojis e left join users u on u.id = e.created_by
    order by e.category, e.name`;
}
