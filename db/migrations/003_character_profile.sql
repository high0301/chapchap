-- 캐릭터 프로필 항목과 전신 이미지(스탠딩). 아바타(정사각)와 별도로 저장한다.
alter table characters
  add column age          text check (age is null or char_length(age) <= 40),
  add column gender       text check (gender is null or char_length(gender) <= 40),
  add column height       text check (height is null or char_length(height) <= 40),
  add column appearance   text check (appearance is null or char_length(appearance) <= 2000),
  add column description  text check (description is null or char_length(description) <= 10000),
  add column portrait     bytea,
  add column portrait_type text check (portrait_type in ('image/webp'));
