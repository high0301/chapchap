-- 회원이 올려 모두가 같이 쓰는 커스텀 이모지. :name: 처럼 이름으로 찾고, 분류로 묶어 보여 준다.
-- 올린 사람만 이름·분류를 고치거나 지울 수 있고, 지우면 그 이모지로 단 반응도 함께 지워진다.
create table custom_emojis (
  id         integer generated always as identity primary key,
  name       text not null unique check (name ~ '^[a-z0-9_ㄱ-ㅎㅏ-ㅣ가-힣]{1,32}$'),
  category   text not null default '' check (char_length(category) <= 20),
  image      bytea not null,
  created_by integer references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 반응은 기본 이모지(emoji) 또는 커스텀 이모지(custom_emoji_id) 중 하나다.
alter table reactions
  alter column emoji drop not null,
  add column custom_emoji_id integer references custom_emojis(id) on delete cascade,
  add constraint reactions_one_emoji check (num_nonnulls(emoji, custom_emoji_id) = 1),
  drop constraint reactions_once,
  add constraint reactions_once unique nulls not distinct (
    board_comment_id, board_memo_id, board_memo_comment_id, document_memo_id, document_memo_comment_id, bookmark_note_id,
    user_id, emoji, custom_emoji_id
  );
