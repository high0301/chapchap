-- 할 일 100% 도장의 기본 그림을 도트 그림에서 '참 잘했어요' 그림(good-red)으로 바꾼다.
-- 도트 그림은 챌린지 도장 전용이 되므로, 할 일 도장에 쓰던 도트 그림도 모두 good-red 로 바꾼다.
-- 직접 올린 그림(img:<id>)은 그대로 둔다.
alter table users alter column todo_stamp set default 'good-red';
update users set todo_stamp = 'good-red' where todo_stamp not like 'img:%';
update todo_stamps set stamp = 'good-red' where stamp is null or stamp not like 'img:%';
