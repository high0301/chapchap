-- 문서 종류. PDF·txt 는 파일 앞부분(%PDF-)으로 가렸는데, html 도 글자 파일이라 따로 적어 둔다.
alter table documents add column kind text not null default 'txt' check (kind in ('pdf', 'txt', 'html'));
update documents set kind = 'pdf' where substring(file from 1 for 5) = '%PDF-'::bytea;
-- 새로 올릴 때는 종류를 꼭 적게 한다
alter table documents alter column kind drop default;
