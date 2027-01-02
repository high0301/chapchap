-- 배포용: 목록 타입에 섬네일 세로타입('thumb-v')을 더한다. 전부터 있던 'thumb' 는 가로타입이다.
alter table spaces drop constraint if exists spaces_list_type_check;
alter table spaces add constraint spaces_list_type_check check (list_type in ('basic', 'thumb', 'thumb-v'));
