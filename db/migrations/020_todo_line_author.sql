-- 대사를 쓴 사람. 캐릭터 대사는 주인과 상대 모두 쓸 수 있고, 각자 자기가 쓴 대사만 보고 고친다.
-- 말풍선에는 쓴 사람과 상관없이 그 캐릭터의 대사 전체에서 하나씩 뽑혀 나온다(남이 써 준 건 뽑혀야 처음 본다).
alter table todo_character_lines add column author_id integer references users(id) on delete cascade;
update todo_character_lines set author_id = user_id;
alter table todo_character_lines alter column author_id set not null;
create index todo_character_lines_author_idx on todo_character_lines(author_id, user_id, id);
