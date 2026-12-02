-- 문서: 누구나 PDF 를 올려 두고 앱 안의 뷰어로 본다.
create table documents (
  id          integer generated always as identity primary key,
  uploaded_by integer references users(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 100),
  file        bytea not null,
  size        integer not null,
  created_at  timestamptz not null default now()
);
create index documents_created_idx on documents(created_at desc, id desc);
