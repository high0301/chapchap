-- 갤러리 게시물에도 이모지 반응을 단다. 게시물이 지워지면 반응도 함께 지워진다.
alter table reactions
  add column gallery_image_id integer references gallery_images(id) on delete cascade,
  drop constraint reactions_one_target,
  add constraint reactions_one_target check (
    num_nonnulls(board_comment_id, board_memo_id, board_memo_comment_id, document_memo_id, document_memo_comment_id, bookmark_note_id,
                 gallery_image_id) = 1
  ),
  drop constraint reactions_once,
  add constraint reactions_once unique nulls not distinct (
    board_comment_id, board_memo_id, board_memo_comment_id, document_memo_id, document_memo_comment_id, bookmark_note_id,
    gallery_image_id, user_id, emoji, custom_emoji_id
  );
create index reactions_gallery_image_idx on reactions(gallery_image_id) where gallery_image_id is not null;
