-- 배포용: 같은 종류의 게시판을 여러 개 만들 수 있게 "게시판(space)" 을 둔다.
-- 사이드바 메뉴 = 숨기지 않은 게시판을 position 순서로. (site_settings.data.menu 는 더 쓰지 않는다)
-- 지금까지의 글은 종류마다 처음 만든 게시판(기본 게시판)에 들어간다.
create table spaces (
  id         integer generated always as identity primary key,
  kind       text not null check (kind in ('profile', 'log', 'gallery', 'documents', 'board', 'world')),
  label      text not null default '' check (char_length(label) <= 20),
  position   integer not null default 0,
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index spaces_kind_idx on spaces(kind, id);

insert into spaces (kind, label, position) values
  ('profile', 'Profile', 0),
  ('log', 'Log', 1),
  ('gallery', 'Gallery', 2),
  ('documents', 'Documents', 3),
  ('board', 'Archive', 4),
  ('world', 'World', 5);

-- 글·이미지·문서가 어느 게시판에 속하는지
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('logs', 'log'),
      ('gallery_images', 'gallery'),
      ('documents', 'documents'),
      ('board_posts', 'board'),
      ('world_posts', 'world'),
      -- 분류·태그·세계·템플릿도 게시판마다 따로
      ('log_categories', 'log'),
      ('gallery_tags', 'gallery'),
      ('board_categories', 'board'),
      ('board_tags', 'board'),
      ('world_categories', 'world'),
      ('world_realms', 'world'),
      ('world_tags', 'world'),
      ('world_templates', 'world')
    ) as v(tbl, kind)
  loop
    execute format('alter table %I add column space_id integer references spaces(id) on delete cascade', t.tbl);
    execute format('update %I set space_id = (select min(id) from spaces where kind = %L)', t.tbl, t.kind);
    execute format('alter table %I alter column space_id set not null', t.tbl);
    execute format('create index %I on %I(space_id)', t.tbl || '_space_idx', t.tbl);
  end loop;
end $$;

-- 이름은 게시판 안에서만 겹치지 않으면 된다
do $$
declare
  t text;
begin
  foreach t in array array['log_categories', 'gallery_tags', 'board_categories', 'board_tags',
                           'world_categories', 'world_realms', 'world_tags', 'world_templates']
  loop
    execute format('alter table %I drop constraint %I', t, t || '_name_key');
    execute format('alter table %I add constraint %I unique (space_id, name)', t, t || '_space_name_key');
  end loop;
end $$;

-- 프로필 화면의 좌/우 캐릭터도 게시판마다 따로 기억한다
create table profile_space_stage (
  space_id  integer primary key references spaces(id) on delete cascade,
  left_id   integer references characters(id) on delete set null,
  right_id  integer references characters(id) on delete set null,
  saved_at  timestamptz
);
insert into profile_space_stage (space_id, left_id, right_id, saved_at)
select (select min(id) from spaces where kind = 'profile'), left_id, right_id, saved_at
from profile_stage where saved_at is not null;
