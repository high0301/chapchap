-- 로그 안의 채팅 페이지(탭). 이 표에 없는 기본 페이지('메인')는 posts.page_id 가 null 인 글이다.
create table log_pages (
  id         integer generated always as identity primary key,
  log_id     integer not null references logs(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);
create index log_pages_log_idx on log_pages(log_id, id);

-- 글이 남아 있는 페이지는 앱에서 지우지 못하게 막는다. 지워진 글만 남았으면 메인으로 돌린다.
alter table posts add column page_id integer references log_pages(id) on delete set null;
create index posts_log_page_idx on posts(log_id, page_id, id) where deleted_at is null;

-- 핸드아웃: 로그에 올려 두고 누구나 레이어 팝업으로 열람하는 자료 (그림 + 설명).
create table log_handouts (
  id           integer generated always as identity primary key,
  log_id       integer not null references logs(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 60),
  body         text not null default '' check (char_length(body) <= 5000),
  image        bytea,
  image_width  integer,
  image_height integer,
  created_by   integer references users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index log_handouts_log_idx on log_handouts(log_id, id);
