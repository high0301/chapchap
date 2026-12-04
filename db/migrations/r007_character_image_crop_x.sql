-- 배포용: 가로로 넓은 스탠딩이 모바일에서 좌우로 잘릴 때 가운데로 둘 가로 위치 (이미지 너비의 %, 0 = 왼쪽 끝, 100 = 오른쪽 끝).
alter table character_images
  add column crop_x real not null default 50 check (crop_x between 0 and 100);
