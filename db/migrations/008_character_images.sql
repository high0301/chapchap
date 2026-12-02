-- 캐릭터의 추가 이미지(표정·포즈). 상태를 나타내는 키워드 하나와 함께 등록한다.
-- standing: 로그 화면 옆에 서는 전신 이미지 / profile: 대화 옆 프로필 사진을 바꿔 끼우는 이미지
create table character_images (
  id           integer generated always as identity primary key,
  character_id integer not null references characters(id) on delete cascade,
  kind         text not null check (kind in ('standing', 'profile')),
  keyword      text not null check (char_length(btrim(keyword)) between 1 and 20),
  image        bytea not null,
  created_at   timestamptz not null default now(),
  unique (character_id, kind, keyword)
);
create index character_images_character_idx on character_images(character_id, kind, id);

-- 글을 쓸 때 고른 스탠딩/프로필. 이미지를 지우면 기본 이미지로 돌아간다.
alter table posts
  add column standing_image_id integer references character_images(id) on delete set null,
  add column avatar_image_id   integer references character_images(id) on delete set null;
