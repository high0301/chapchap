-- '섬네일 리스트' 목록 타입에서 쓰는 글 섬네일. 로그·아카이브·WORLD·문서 중 하나에만 붙고, 글이 지워지면 함께 지워진다.
-- 게시판별 목록 타입은 site_settings.data 의 listTypes 에 둔다 (lib/list-type.ts).
-- 그림을 바꾸면 줄을 새로 만들어 id 가 달라진다 (이미지 주소를 오래 캐시하기 위해).
create table post_thumbs (
  id            integer generated always as identity primary key,
  log_id        integer unique references logs(id) on delete cascade,
  board_post_id integer unique references board_posts(id) on delete cascade,
  world_post_id integer unique references world_posts(id) on delete cascade,
  document_id   integer unique references documents(id) on delete cascade,
  image         bytea not null,
  created_at    timestamptz not null default now(),
  constraint post_thumbs_one_target check (num_nonnulls(log_id, board_post_id, world_post_id, document_id) = 1)
);
