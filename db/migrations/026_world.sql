-- WORLD: 세계관 설정·인물·기록을 남기는 게시판. 본문은 글쓴이가 자유롭게 더한 "필드" 목록(fields)이다.
-- fields: [{ "id", "type", "title", "span"(1~4 칸 너비), "rows"(1~4 칸 높이), 종류별 값 }]
--   heading: 값 없음 / text, longtext: "text" / list: "items" / link: "url", "label" / image: "images"(world_images id)
-- search_text 는 제목·필드 제목·필드 값을 이어 붙인 검색용 글.
create table world_categories (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);

create table world_posts (
  id          integer generated always as identity primary key,
  author_id   integer references users(id) on delete set null,
  title       text not null check (char_length(title) between 1 and 100),
  category_id integer references world_categories(id) on delete set null,
  fields      jsonb not null default '[]',
  search_text text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index world_posts_created_idx on world_posts(created_at desc, id desc);
create index world_posts_category_idx on world_posts(category_id);

create table world_tags (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);
create table world_post_tags (
  post_id integer not null references world_posts(id) on delete cascade,
  tag_id  integer not null references world_tags(id) on delete cascade,
  primary key (post_id, tag_id)
);
create index world_post_tags_tag_idx on world_post_tags(tag_id, post_id);

-- 이미지는 고르는 즉시 한 장씩 올려 두고(post_id 없음), 글을 저장할 때 그 글에 붙인다.
-- 저장하지 않고 남은 이미지는 다음 저장 때 하루가 지난 것부터 지운다.
create table world_images (
  id          integer generated always as identity primary key,
  post_id     integer references world_posts(id) on delete cascade,
  uploader_id integer references users(id) on delete set null,
  image       bytea not null,
  width       integer not null,
  height      integer not null,
  created_at  timestamptz not null default now()
);
create index world_images_post_idx on world_images(post_id);

-- 필드 구성 템플릿(값 없이 종류·제목·너비·높이만). 누구나 만들고 덮어쓰고 지운다.
create table world_templates (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 30),
  fields     jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table world_comments (
  id         integer generated always as identity primary key,
  post_id    integer not null references world_posts(id) on delete cascade,
  author_id  integer references users(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index world_comments_post_idx on world_comments(post_id, id);

-- 메모: 필드(field_id) 상자 안의 비율 자리(0~1)에 핀으로 붙인다. 필드를 지우면 저장할 때 함께 지운다.
create table world_memos (
  id         integer generated always as identity primary key,
  post_id    integer not null references world_posts(id) on delete cascade,
  field_id   text not null check (char_length(field_id) between 1 and 40),
  x          real not null check (x between 0 and 1),
  y          real not null check (y between 0 and 1),
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  author_id  integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index world_memos_post_idx on world_memos(post_id, id);

create table world_memo_comments (
  id         integer generated always as identity primary key,
  memo_id    integer not null references world_memos(id) on delete cascade,
  author_id  integer references users(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index world_memo_comments_memo_idx on world_memo_comments(memo_id, id);
