-- 비밀글: 로그·아카이브·WORLD 글에 비밀 표시와 (선택) 열람 비밀번호를 둔다.
-- 사이트 관리자(먼저 가입한 두 사람)는 항상 읽고, 그 밖의 사람(방문자 등)은 비밀번호를 맞혀야만 읽는다.
-- secret_password 는 scrypt 해시(lib/password.mjs). 비밀번호 없이 비밀로만 두면 null.
alter table logs        add column secret boolean not null default false, add column secret_password text;
alter table board_posts add column secret boolean not null default false, add column secret_password text;
alter table world_posts add column secret boolean not null default false, add column secret_password text;

-- 비밀번호를 맞힌 사람이 그 글을 다시 열 수 있게 남겨 둔다.
-- actor_id 는 Viewer.actorId (회원은 user id, 방문자는 -visitor id). 비밀번호를 바꾸거나 없애면 그 글의 줄을 지운다.
create table secret_unlocks (
  actor_id   integer not null,
  kind       text not null check (kind in ('log', 'board', 'world')),
  post_id    integer not null,
  created_at timestamptz not null default now(),
  primary key (actor_id, kind, post_id)
);
