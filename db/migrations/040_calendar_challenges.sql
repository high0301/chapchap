-- 캘린더 도장: 할 일 목록이 100% 가 된 날(서울 기준)에 하나 찍힌다. 나중에 체크를 풀어도 도장은 남는다.
-- seen_at: 캘린더에서 '꿍' 찍히는 모션을 보여 줬는지. 비어 있으면 캘린더를 열 때 한 번 찍어 보인다.
create table todo_stamps (
  user_id    integer not null references users(id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  seen_at    timestamptz,
  primary key (user_id, day)
);

-- 챌린지: 투두와 별개로 스스로 정한 목표. 기간(start_day ~ end_day, 둘 다 포함) 안에 goal 번 도장을 찍으면 달성.
-- period: week(7일) / month(한 달) / custom(직접 정한 일 수). 기간은 만들 때 계산해 end_day 로 저장한다.
-- reward: 달성하면 나에게 주기로 약속한 선물(비워 둘 수 있다).
-- completed_at: 달성한 때. xp: 그때 받은 경험치. 기간이 지나도록 달성 못 하면 실패(따로 저장하지 않고 날짜로 판단).
create table challenges (
  id           integer generated always as identity primary key,
  user_id      integer not null references users(id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 40),
  icon         text not null check (char_length(icon) <= 20),
  period       text not null check (period in ('week', 'month', 'custom')),
  start_day    date not null,
  end_day      date not null check (end_day >= start_day),
  goal         integer not null check (goal between 1 and 366),
  reward       text check (reward is null or char_length(reward) <= 100),
  completed_at timestamptz,
  xp           integer not null default 0,
  created_at   timestamptz not null default now()
);
create index challenges_user_idx on challenges(user_id, id desc);

-- 챌린지 도장: 그 날 해냈다고 스스로 찍은 기록
create table challenge_checks (
  challenge_id integer not null references challenges(id) on delete cascade,
  day          date not null,
  created_at   timestamptz not null default now(),
  primary key (challenge_id, day)
);

-- 챌린지를 달성해 쌓은 경험치. 챌린지를 지워도 줄지 않는다. 레벨은 이 값으로 계산한다(lib/challenge-shared.ts).
alter table users add column challenge_xp integer not null default 0;
