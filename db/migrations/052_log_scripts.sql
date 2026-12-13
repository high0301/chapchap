-- 로그 스크립트: 로그를 만든 사람이 올리는 JSON. 채팅에 "[@키워드]" 를 보내면 정해진 문장이 한 줄씩 나온다.
-- 로그마다 하나. 다시 올리면 바뀌고 진행(state)도 처음으로 돌아간다.
create table log_scripts (
  log_id     integer primary key references logs(id) on delete cascade,
  name       text not null,
  -- 검사를 마친 스크립트 (lib/script-format.ts 의 Script)
  data       jsonb not null,
  -- 항목별로 지금까지 부른 횟수 { "<항목 번호>": n }. 방 전체가 함께 쓴다.
  state      jsonb not null default '{}',
  created_by integer references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- "[@키워드]" 글에 붙는 스크립트 대답 { name, keyword, text, revealed: [핸드아웃 제목] }. 주사위처럼 글과 함께 남는다.
alter table posts add column script jsonb;

-- 스크립트가 만든 핸드아웃.
--   guide : 올릴 때 자동으로 넣는 사용법 (바로 공개)
--   sealed: 아무에게도 보이지 않게 넣어 두었다가(created_by null, published_at null) 조건을 채우면 공개
alter table log_handouts
  add column script_role text check (script_role in ('guide', 'sealed')),
  add column script_key  text;
