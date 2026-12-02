-- 홈 화면 꾸미기 (Settings → Home). 대제목·문구·시작일·레이아웃·카드는 한 줄짜리 표에 JSON 으로 두고,
-- 배경·대표·카드 이미지는 site_assets 에 둔다. 빈 값은 lib/site-settings-shared.ts 의 기본값으로 채워 읽는다.
-- release 브랜치(r002, r003)와 같은 표라서, 이미 있으면 그대로 둔다.
create table if not exists site_settings (
  id         smallint primary key default 1 check (id = 1),
  data       jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into site_settings (id) values (1) on conflict (id) do nothing;

create table if not exists site_assets (
  key        text primary key,
  data       bytea not null,
  updated_at timestamptz not null default now()
);
