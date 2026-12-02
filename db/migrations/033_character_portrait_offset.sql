-- 프로필 화면에서 전신 이미지를 끌어 옮긴 위치. 이미지 자신의 너비/높이에 대한 % 로, 화면 크기가 달라도 같은 자리에 선다.
alter table characters
  add column portrait_x real not null default 0,
  add column portrait_y real not null default 0;
