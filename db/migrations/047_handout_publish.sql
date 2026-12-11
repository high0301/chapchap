-- 핸드아웃 공개. null 이면 올린 사람에게만 보인다(다른 사람에게는 목록·그림 모두 없음).
alter table log_handouts add column published_at timestamptz;
-- 이미 올라간 것은 지금까지처럼 모두에게 보인다.
update log_handouts set published_at = created_at;

-- 공개된 핸드아웃을 누가 확인(팝업으로 열어 봄)했는지. 확인 안 한 것이 있으면 버튼에 알림 표시가 붙는다.
create table log_handout_reads (
  handout_id integer not null references log_handouts(id) on delete cascade,
  user_id    integer not null references users(id) on delete cascade,
  primary key (handout_id, user_id)
);
-- 이미 올라간 것은 확인한 것으로 둔다 (새 기능 전부터 있던 것에 알림이 붙지 않게).
insert into log_handout_reads (handout_id, user_id)
select h.id, u.id from log_handouts h cross join users u;
