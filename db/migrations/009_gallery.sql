-- 갤러리: 누구나 이미지를 올리고, 어떤 로그(이야기)와 이어지는지 태그로 고른다.
create table gallery_images (
  id          integer generated always as identity primary key,
  uploaded_by integer references users(id) on delete set null,
  caption     text check (caption is null or char_length(caption) between 1 and 200),
  image       bytea not null,
  width       integer not null,
  height      integer not null,
  created_at  timestamptz not null default now()
);
create index gallery_images_created_idx on gallery_images(created_at desc, id desc);

create table gallery_image_logs (
  image_id integer not null references gallery_images(id) on delete cascade,
  log_id   integer not null references logs(id) on delete cascade,
  primary key (image_id, log_id)
);
create index gallery_image_logs_log_idx on gallery_image_logs(log_id, image_id);
