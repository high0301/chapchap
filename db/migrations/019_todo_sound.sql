-- 투두 캐릭터를 누를 때 나는 소리 (lib/types.ts TODO_SOUNDS 의 key). 'random' 이면 그중 무작위, 'none' 이면 소리 없음.
alter table users add column todo_sound text not null default 'random' check (char_length(todo_sound) <= 20);
