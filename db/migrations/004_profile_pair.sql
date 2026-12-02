-- 프로필 화면에서 마지막으로 고른 좌/우 캐릭터 (계정별).
-- profile_saved_at 이 null 이면 한 번도 고른 적 없음 → 기본 조합을 보여 준다.
-- (일부러 비운 슬롯은 profile_left/right 가 null 이고 profile_saved_at 은 채워져 있다)
alter table users
  add column profile_left     integer references characters(id) on delete set null,
  add column profile_right    integer references characters(id) on delete set null,
  add column profile_saved_at timestamptz;
