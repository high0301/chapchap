-- 로그 안의 글에 꽂는 책갈피. 로그를 함께 쓰는 사람 모두가 같이 본다(글 하나에 하나).
create table bookmarks (
  post_id    integer primary key references posts(id) on delete cascade,
  created_by integer references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 책갈피에 덧붙이는 메모. 누가 언제 적었는지 함께 보여 준다.
create table bookmark_notes (
  id         integer generated always as identity primary key,
  post_id    integer not null references bookmarks(post_id) on delete cascade,
  author_id  integer references users(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index bookmark_notes_post_idx on bookmark_notes(post_id, id);
