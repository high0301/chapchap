-- WORLD 중요도(1~5): 높을수록 목록 앞에 온다. 같은 중요도끼리는 최신순.
alter table world_posts add column importance smallint not null default 1 check (importance between 1 and 5);

-- 세계의 분류: 글이 속한 세계. 카테고리와 따로, 글마다 하나만 고른다. 글 연결은 같은 분류 안에서만 한다.
create table world_realms (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);
alter table world_posts add column realm_id integer references world_realms(id) on delete set null;
create index world_posts_realm_idx on world_posts(realm_id);

-- 연관성 보드 위 카드 자리(보드 너비·높이에 대한 비율 0~1). 아직 옮긴 적 없으면 null 이고 화면이 자동으로 놓는다.
alter table world_posts
  add column board_x real check (board_x between 0 and 1),
  add column board_y real check (board_y between 0 and 1);

-- 글 연결 (양방향). 한 쌍을 한 줄로, 작은 id 를 a 에 둔다.
create table world_links (
  a_id integer not null references world_posts(id) on delete cascade,
  b_id integer not null references world_posts(id) on delete cascade,
  primary key (a_id, b_id),
  check (a_id < b_id)
);
create index world_links_b_idx on world_links(b_id);
