-- 로그 카테고리: 로그마다 하나만 고른다. 로그를 쓸 때 새로 만들 수도 있고, 목록에서 이름을 바꾸거나 지울 수 있다.
create table log_categories (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);

alter table logs
  add column category_id integer references log_categories(id) on delete set null,
  -- 로그 순서: 바로 앞에 오는 로그를 하나 고른다. 한 로그 뒤에는 한 로그만 이어진다(갈래 없음).
  add column prev_log_id integer unique references logs(id) on delete set null check (prev_log_id <> id);
create index logs_category_idx on logs(category_id);
