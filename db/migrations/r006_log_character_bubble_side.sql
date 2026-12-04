-- 배포용: 로그마다 캐릭터의 말풍선이 붙는 쪽 (스탠딩 위치와 따로 고른다). null 이면 예전처럼 왼쪽.
alter table log_characters
  add column bubble_side text check (bubble_side in ('left', 'right'));
