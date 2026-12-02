-- 로그 대화에서 보여 줄 이름. 비어 있으면 풀네임(name)을 쓴다.
alter table characters
  add column short_name text check (short_name is null or char_length(short_name) between 1 and 40);
