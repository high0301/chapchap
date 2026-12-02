-- 비밀글을 갤러리 게시물·문서에도 둔다 (034_secret_posts.sql 과 같은 규칙).
alter table gallery_images add column secret boolean not null default false, add column secret_password text;
alter table documents      add column secret boolean not null default false, add column secret_password text;

alter table secret_unlocks
  drop constraint secret_unlocks_kind_check,
  add constraint secret_unlocks_kind_check check (kind in ('log', 'board', 'world', 'gallery', 'document'));
