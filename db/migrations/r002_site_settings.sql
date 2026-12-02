-- 배포용: 사이트 주인이 Settings 에서 채우는 값 (사이트 제목, 홈 문구, 테마 색). 한 줄짜리 표에 JSON 으로 둔다.
-- 원본(master)의 030_site_home.sql 이 같은 표를 먼저 만들 수 있다 (새로 설치하면 030 이 먼저 돈다). 그래서 이미 있으면 그대로 둔다.
-- 빈 값은 lib/site-settings-shared.ts 의 기본값으로 채워 읽는다.
create table if not exists site_settings (
  id         smallint primary key default 1 check (id = 1),
  data       jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into site_settings (id) values (1) on conflict (id) do nothing;
