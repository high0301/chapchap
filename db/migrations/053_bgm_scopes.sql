-- 로그·캐릭터별 BGM. 둘 다 비어 있으면 사이트 전체 BGM (Settings → BGM).
-- 로그 BGM 은 로그 수정 화면에서 로그를 만든 사람이, 캐릭터 BGM 은 캐릭터 수정 화면에서 주인이 등록한다.
-- 그 로그 방·프로필 화면에 들어가면 오른쪽 위 플레이어가 전체 BGM 대신 이 곡들을 튼다.
alter table bgm_tracks
  add column log_id integer references logs (id) on delete cascade,
  add column character_id integer references characters (id) on delete cascade,
  add check (log_id is null or character_id is null);
create index bgm_tracks_log on bgm_tracks (log_id, sort, id) where log_id is not null;
create index bgm_tracks_character on bgm_tracks (character_id, sort, id) where character_id is not null;
