-- 배포용: Settings 에서 올린 로고 이미지 (512px 정사각 PNG 로 다시 인코딩해 둔다). 없으면 기본 로고(public/logo.svg).
-- 030_site_home.sql 이 먼저 만들었으면 그대로 둔다.
create table if not exists site_assets (
  key        text primary key,
  data       bytea not null,
  updated_at timestamptz not null default now()
);
