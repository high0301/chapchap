-- 투두 캐릭터를 누를 때 튀어나오는 파티클 (lib/types.ts TODO_PARTICLES 의 key). 'random' 이면 그중 무작위, 'none' 이면 없음.
alter table users add column todo_particle text not null default 'heart' check (char_length(todo_particle) <= 20);
