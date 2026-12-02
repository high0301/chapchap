-- 게시판: 카카오톡·트위터 등에서 주고받은 대화를 붙여 넣어 게시물로 올린다.
-- 원문(raw)을 그대로 두고 볼 때마다 파싱한다. 화자 이름·좌우는 speakers 에 덮어쓸 값만 둔다.
create table board_posts (
  id         integer generated always as identity primary key,
  author_id  integer references users(id) on delete set null,
  title      text not null check (char_length(title) between 1 and 100),
  format     text not null check (format in ('kakao', 'twitter', 'text')),
  raw        text not null check (char_length(raw) between 1 and 500000),
  -- [{ "name": 원문 이름, "label": 보여 줄 이름, "side": "left" | "right" }]
  speakers   jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_posts_created_idx on board_posts(created_at desc, id desc);

create table board_comments (
  id         integer generated always as identity primary key,
  post_id    integer not null references board_posts(id) on delete cascade,
  author_id  integer references users(id) on delete set null,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index board_comments_post_idx on board_comments(post_id, id);
