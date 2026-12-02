-- PDF 쪽에 꽂는 책갈피. 문서를 보는 사람 모두가 같이 본다(쪽 하나에 하나).
create table document_bookmarks (
  document_id integer not null references documents(id) on delete cascade,
  page        integer not null check (page between 1 and 100000),
  created_by  integer references users(id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (document_id, page)
);

-- PDF 쪽 위의 한 점에 다는 메모. 위치는 쪽 크기에 대한 비율(0~1)이라 확대/축소해도 같은 자리에 붙는다.
create table document_memos (
  id          integer generated always as identity primary key,
  document_id integer not null references documents(id) on delete cascade,
  page        integer not null check (page between 1 and 100000),
  x           real not null check (x between 0 and 1),
  y           real not null check (y between 0 and 1),
  body        text not null check (char_length(btrim(body)) between 1 and 1000),
  author_id   integer references users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index document_memos_doc_idx on document_memos(document_id, page, id);
