-- PDF 메모에 다는 댓글. 메모를 단 사람과 앞서 댓글을 단 사람에게 푸시로 알린다.
create table document_memo_comments (
  id         integer generated always as identity primary key,
  memo_id    integer not null references document_memos(id) on delete cascade,
  author_id  integer references users(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index document_memo_comments_memo_idx on document_memo_comments(memo_id, id);
