-- 투두: 계정마다 자기 목록. 화면에는 두 계정의 목록이 좌/우로 나란히 뜨고, 고치는 건 자기 것만.
-- day: 만든 날(서울 기준). '매일 새로' 를 고른 계정은 오늘 것만 보이고, 지난 날 것은 지운다.
create table todos (
  id         integer generated always as identity primary key,
  user_id    integer not null references users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 200),
  done_at    timestamptz,
  day        date not null default (now() at time zone 'Asia/Seoul')::date,
  created_at timestamptz not null default now()
);
create index todos_user_idx on todos(user_id, id);

-- 목록을 날마다 새로 시작할지(true) 계속 둘지(false)
alter table users add column todo_daily boolean not null default false;

-- 투두 화면 아래에 서는 계정별 캐릭터. 누를 때마다 등록한 이미지 중 하나로 바뀐다.
create table todo_character_images (
  id         integer generated always as identity primary key,
  user_id    integer not null references users(id) on delete cascade,
  image      bytea not null,
  updated_at timestamptz not null default now()
);
create index todo_character_images_user_idx on todo_character_images(user_id, id);

-- 투두를 하나 끝낼 때마다 이 중 하나를 말풍선으로 띄운다.
create table todo_character_lines (
  id      integer generated always as identity primary key,
  user_id integer not null references users(id) on delete cascade,
  body    text not null check (char_length(btrim(body)) between 1 and 100)
);
create index todo_character_lines_user_idx on todo_character_lines(user_id, id);
