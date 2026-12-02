-- 투두 잠금: 잠그면 100% 가 될 때까지 할 일을 추가·삭제할 수 없다(체크는 된다).
-- 잠긴 채 100% 가 되면 선물과 100% 한정 대사를 받고 잠금이 풀린다. 그때의 할 일에는 rewarded_at 을 남기고,
-- 그 할 일들을 다 지우기 전까지는 다시 잠글 수 없다. 100% 전에 스스로 풀면 선물은 없다.
alter table users add column todo_locked boolean not null default false;
alter table todos add column rewarded_at timestamptz;

-- 100% 한정 대사. 일반 대사와 같은 표에 두고 finish 로 나눈다. 100% 대사는 상대만 써 준다.
alter table todo_character_lines add column finish boolean not null default false;

-- 상대가 내 캐릭터에게 준비해 두는 선물(나는 받기 전까지 볼 수 없다). 100% 가 되면 이 중 하나를 받는다.
create table todo_gifts (
  id         integer generated always as identity primary key,
  user_id    integer not null references users(id) on delete cascade, -- 받을 사람(캐릭터 주인)
  author_id  integer not null references users(id) on delete cascade, -- 준비한 사람
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  image      bytea not null,
  created_at timestamptz not null default now()
);
create index todo_gifts_user_idx on todo_gifts(user_id, id);

-- 받은 선물 = 잠근 목록을 100% 해낸 기록. 준비된 선물이 없었으면 name/image 가 비어 있다.
-- 준비해 둔 선물을 나중에 지워도 받은 기록은 남도록 이름과 그림을 옮겨 담는다.
create table todo_received_gifts (
  id          integer generated always as identity primary key,
  user_id     integer not null references users(id) on delete cascade,
  name        text,
  image       bytea,
  received_at timestamptz not null default now()
);
create index todo_received_gifts_user_idx on todo_received_gifts(user_id, id desc);
