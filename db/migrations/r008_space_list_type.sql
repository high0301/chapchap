-- 배포용: 목록 타입(기본 / 섬네일 리스트)을 게시판(space)마다 고른다. 섬네일은 056 의 post_thumbs 에 담긴다.
alter table spaces
  add column list_type text not null default 'basic' check (list_type in ('basic', 'thumb'));
