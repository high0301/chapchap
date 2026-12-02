-- 메모·댓글에 다는 이모지 반응. 한 사람이 한 글에 종류마다 하나씩 누를 수 있다.
-- 아카이브 댓글·메모·메모 댓글, 문서 메모·메모 댓글, 로그 책갈피 메모 중 하나에만 달리고,
-- 대상이 지워지면 반응도 함께 지워진다.
create table reactions (
  id                       integer generated always as identity primary key,
  board_comment_id         integer references board_comments(id) on delete cascade,
  board_memo_id            integer references board_memos(id) on delete cascade,
  board_memo_comment_id    integer references board_memo_comments(id) on delete cascade,
  document_memo_id         integer references document_memos(id) on delete cascade,
  document_memo_comment_id integer references document_memo_comments(id) on delete cascade,
  bookmark_note_id         integer references bookmark_notes(id) on delete cascade,
  user_id                  integer not null references users(id) on delete cascade,
  emoji                    text not null check (emoji in ('like', 'heart', 'laugh', 'clap', 'sad', 'fire')),
  created_at               timestamptz not null default now(),
  constraint reactions_one_target check (
    num_nonnulls(board_comment_id, board_memo_id, board_memo_comment_id, document_memo_id, document_memo_comment_id, bookmark_note_id) = 1
  ),
  constraint reactions_once unique nulls not distinct (
    board_comment_id, board_memo_id, board_memo_comment_id, document_memo_id, document_memo_comment_id, bookmark_note_id, user_id, emoji
  )
);
create index reactions_board_comment_idx on reactions(board_comment_id) where board_comment_id is not null;
create index reactions_board_memo_idx on reactions(board_memo_id) where board_memo_id is not null;
create index reactions_board_memo_comment_idx on reactions(board_memo_comment_id) where board_memo_comment_id is not null;
create index reactions_document_memo_idx on reactions(document_memo_id) where document_memo_id is not null;
create index reactions_document_memo_comment_idx on reactions(document_memo_comment_id) where document_memo_comment_id is not null;
create index reactions_bookmark_note_idx on reactions(bookmark_note_id) where bookmark_note_id is not null;
