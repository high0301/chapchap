-- 사이트 BGM 재생 목록 (Settings → BGM). 화면 오른쪽 위 플레이어가 이 순서대로 튼다.
-- file: 직접 올린 오디오 (audio 에 원본 그대로), youtube: 유튜브 영상 ID 만 둔다 (영상은 공식 임베드 플레이어로만 튼다).
create table bgm_tracks (
  id         serial primary key,
  kind       text not null check (kind in ('file', 'youtube')),
  title      text not null default '',
  youtube_id text,
  audio      bytea,
  mime       text,
  sort       integer not null default 0,
  created_by integer references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'file' and audio is not null and mime is not null and youtube_id is null)
    or (kind = 'youtube' and youtube_id is not null and audio is null)
  )
);
-- 오디오는 이미 압축된 데이터라 다시 압축하지 않고, 구간 요청(Range)을 조각만 읽어 보낼 수 있게 external 로 둔다.
alter table bgm_tracks alter column audio set storage external;
create index bgm_tracks_sort on bgm_tracks (sort, id);
