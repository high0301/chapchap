-- 내가 직접 올리는 도장 그림. 기본 도트 그림(lib/challenge-shared.ts STAMP_DOTS)과 함께 고를 수 있다.
-- pixel: 작은 도트 그림이면 true. 크기를 그대로 두고 화면에서 뭉개지지 않게 키운다.
create table stamp_images (
  id         integer generated always as identity primary key,
  user_id    integer not null references users(id) on delete cascade,
  image      bytea not null,
  pixel      boolean not null default false,
  created_at timestamptz not null default now()
);
create index stamp_images_user_idx on stamp_images(user_id, id);

-- 할 일 100% 도장으로 쓸 그림. 도트 그림 key 이거나 'img:<stamp_images.id>'.
alter table users add column todo_stamp text not null default 'heart' check (char_length(todo_stamp) <= 20);

-- 그 날 찍힌 도장 그림. 나중에 할 일 도장을 바꿔도 지난 날 도장은 그대로 남는다.
alter table todo_stamps add column stamp text check (stamp is null or char_length(stamp) <= 20);
