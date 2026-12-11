-- 로그 화면 방식. unified(기본): 지금까지의 한 화면(탭으로 페이지 전환)
-- personal(통합·개인): 참가자마다 개인 대화창이 좌우로 나뉘고(주인만 씀), 통합 대화(기본 페이지)는 가운데 플로팅 창으로 연다.
alter table logs add column mode text not null default 'unified' check (mode in ('unified', 'personal'));

-- 개인 페이지: 그 참가자(캐릭터 주인)의 페이지. 이름은 주인 이름을 따라간다.
alter table log_pages add column owner_id integer references users(id) on delete cascade;
create unique index log_pages_owner_idx on log_pages(log_id, owner_id) where owner_id is not null;

-- 통합 대화를 어디까지 봤는지. 상대가 그 뒤로 말을 걸었으면 들어올 때 통합 창부터 연다.
create table log_shared_reads (
  log_id       integer not null references logs(id) on delete cascade,
  user_id      integer not null references users(id) on delete cascade,
  last_post_id integer not null default 0,
  primary key (log_id, user_id)
);
