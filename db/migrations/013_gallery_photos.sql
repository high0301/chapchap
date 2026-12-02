-- 갤러리 게시물 하나에 이미지를 여러 장 담는다. gallery_images 는 게시물(설명·로그·태그), 실제 이미지는 gallery_photos.
create table gallery_photos (
  id         integer generated always as identity primary key,
  image_id   integer not null references gallery_images(id) on delete cascade,
  position   integer not null,
  image      bytea not null,
  width      integer not null,
  height     integer not null,
  created_at timestamptz not null default now()
);
create index gallery_photos_image_idx on gallery_photos(image_id, position, id);

-- 기존 이미지는 같은 id 로 옮겨, 이미 캐시된 /api/gallery/{id} 주소가 그대로 맞게 한다.
insert into gallery_photos (id, image_id, position, image, width, height, created_at)
overriding system value
select id, id, 0, image, width, height, created_at from gallery_images;
select setval(pg_get_serial_sequence('gallery_photos', 'id'), coalesce((select max(id) from gallery_photos), 0) + 1, false);

alter table gallery_images
  drop column image,
  drop column width,
  drop column height,
  -- 미리보기 필터: 목록·로그 섬네일에서 흐리게 가린다. 크게 보기에서는 그대로 보인다.
  add column blur boolean not null default false;
