-- 아카이브 카테고리: 게시물마다 하나만 고른다. 글을 쓸 때 새로 만들 수도 있고, 목록에서 이름을 바꾸거나 지울 수 있다.
create table board_categories (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);
alter table board_posts add column category_id integer references board_categories(id) on delete set null;
create index board_posts_category_idx on board_posts(category_id);

-- 아카이브 태그: 여러 개를 붙인다. 만든 태그는 게시물이 없어져도 남아 다시 고를 수 있다.
create table board_tags (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);
create table board_post_tags (
  post_id integer not null references board_posts(id) on delete cascade,
  tag_id  integer not null references board_tags(id) on delete cascade,
  primary key (post_id, tag_id)
);
create index board_post_tags_tag_idx on board_post_tags(tag_id, post_id);

-- 대화 위에 핀으로 붙이는 메모. 몇 번째 줄(파싱한 항목 순서)에 붙었는지와 그 줄 상자 안의 비율 자리(0~1)를 둔다.
-- 화면 폭이 바뀌어 말풍선이 줄바꿈되어도 같은 메시지 옆에 붙어 있다.
create table board_memos (
  id         integer generated always as identity primary key,
  post_id    integer not null references board_posts(id) on delete cascade,
  item_index integer not null check (item_index between 0 and 100000),
  x          real not null check (x between 0 and 1),
  y          real not null check (y between 0 and 1),
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  author_id  integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index board_memos_post_idx on board_memos(post_id, item_index, id);

create table board_memo_comments (
  id         integer generated always as identity primary key,
  memo_id    integer not null references board_memos(id) on delete cascade,
  author_id  integer references users(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index board_memo_comments_memo_idx on board_memo_comments(memo_id, id);
