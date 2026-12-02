-- 방문자: 회원가입 코드와 별개인 방문자 코드를 입력하면 읽기(와 이모지 반응)만 할 수 있는 접속을 받는다.
-- 코드와 열람 범위는 Settings → 공용 설정에서 정한다. code 가 비어 있으면 방문자를 받지 않는다.
create table visitor_settings (
  id           smallint primary key default 1 check (id = 1),
  code         text check (code is null or char_length(code) between 4 and 64),
  -- 방문자가 볼 수 있는 메뉴 (lib/visitor-shared.ts 의 VISITOR_SECTIONS)
  sections     text[] not null default '{}',
  -- 갤러리에서 가리기(blur) 해 둔 게시물도 보여 줄지
  show_blurred boolean not null default false,
  updated_at   timestamptz not null default now()
);
insert into visitor_settings (id) values (1);

-- 방문자 접속 하나가 한 줄이다. 반응을 단 방문자를 구분하는 데도 쓰므로 지우지 않고 만료만 시킨다.
create table visitors (
  id         integer generated always as identity primary key,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 방문자도 이모지 반응을 단다. 회원(user_id) 또는 방문자(visitor_id) 중 하나만 채운다.
alter table reactions
  alter column user_id drop not null,
  add column visitor_id integer references visitors(id) on delete cascade,
  add constraint reactions_one_actor check (num_nonnulls(user_id, visitor_id) = 1),
  drop constraint reactions_once,
  add constraint reactions_once unique nulls not distinct (
    board_comment_id, board_memo_id, board_memo_comment_id, document_memo_id, document_memo_comment_id, bookmark_note_id,
    gallery_image_id, user_id, visitor_id, emoji, custom_emoji_id
  );
