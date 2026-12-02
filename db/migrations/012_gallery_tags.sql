-- 갤러리 태그: 직접 입력해서 만든 태그는 이미지가 없어져도 목록에 남아 다시 고를 수 있다.
create table gallery_tags (
  id         integer generated always as identity primary key,
  name       text not null unique check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now()
);

create table gallery_image_tags (
  image_id integer not null references gallery_images(id) on delete cascade,
  tag_id   integer not null references gallery_tags(id) on delete cascade,
  primary key (image_id, tag_id)
);
create index gallery_image_tags_tag_idx on gallery_image_tags(tag_id, image_id);
