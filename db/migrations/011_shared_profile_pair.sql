-- 프로필 화면의 좌/우 캐릭터를 계정별이 아니라 모두가 같이 보도록 한 줄에 저장한다.
-- saved_at 이 null 이면 아무도 고른 적 없음 → 기본 조합을 보여 준다.
-- (일부러 비운 슬롯은 left_id/right_id 가 null 이고 saved_at 은 채워져 있다)
create table profile_stage (
  id        boolean primary key default true check (id),
  left_id   integer references characters(id) on delete set null,
  right_id  integer references characters(id) on delete set null,
  saved_at  timestamptz
);

-- 계정별로 저장돼 있던 것 중 가장 최근 조합에서 시작한다.
insert into profile_stage (left_id, right_id, saved_at)
select profile_left, profile_right, profile_saved_at
from users
where profile_saved_at is not null
order by profile_saved_at desc
limit 1;

insert into profile_stage (id) values (true) on conflict do nothing;

-- users.profile_left/right/saved_at 은 더 쓰지 않는다. 배포 중 잠깐 남아 있는 옛 서버가 읽을 수 있어 지우지는 않는다.
