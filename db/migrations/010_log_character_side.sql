-- 로그마다 캐릭터의 스탠딩이 서는 쪽. null 이면 예전처럼 보는 사람 기준(내 캐릭터 오른쪽, 상대 왼쪽).
alter table log_characters
  add column side text check (side in ('left', 'right'));
