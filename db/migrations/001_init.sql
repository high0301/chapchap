-- 사용자: 회원가입 없음. scripts/create-user.mjs 로만 생성.
create table users (
  id            integer generated always as identity primary key,
  username      text not null unique check (username ~ '^[a-z0-9_]{3,32}$'),
  display_name  text not null check (char_length(display_name) between 1 and 40),
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- 세션: 쿠키에는 랜덤 토큰, DB에는 토큰의 sha256 만 저장한다.
create table sessions (
  id         text primary key,
  user_id    integer not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions(user_id);
create index sessions_expires_idx on sessions(expires_at);

create table characters (
  id          integer generated always as identity primary key,
  owner_id    integer not null references users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  avatar      bytea,
  avatar_type text check (avatar_type in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index characters_owner_idx on characters(owner_id);

create table logs (
  id         integer generated always as identity primary key,
  title      text check (title is null or char_length(title) between 1 and 100),
  log_date   date not null default current_date,
  created_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index logs_date_idx on logs(log_date desc, id desc);

-- 로그에서 사용할 수 있는 캐릭터
create table log_characters (
  log_id       integer not null references logs(id) on delete cascade,
  character_id integer not null references characters(id) on delete cascade,
  primary key (log_id, character_id)
);
create index log_characters_character_idx on log_characters(character_id);

-- rev: 생성/수정/삭제마다 새로 발급되는 단조 증가 값. 클라이언트 재동기화 기준.
create sequence post_rev_seq as bigint;

create table posts (
  id           integer generated always as identity primary key,
  log_id       integer not null references logs(id) on delete cascade,
  author_id    integer not null references users(id) on delete restrict,
  kind         text not null check (kind in ('character', 'narration')),
  character_id integer references characters(id) on delete restrict,
  body         text not null check (char_length(body) <= 20000),
  rev          bigint not null default nextval('post_rev_seq'),
  created_at   timestamptz not null default now(),
  edited_at    timestamptz,
  deleted_at   timestamptz,
  check ((kind = 'character') = (character_id is not null))
);
create index posts_log_id_idx on posts(log_id, id);
create index posts_log_rev_idx on posts(log_id, rev);

create table push_subscriptions (
  id         integer generated always as identity primary key,
  user_id    integer not null references users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on push_subscriptions(user_id);
