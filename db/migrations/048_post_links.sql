-- 로그 글에 거는 링크 [{ label, url }]. 말풍선 아래에 카드로 붙고, 로그의 링크 모아보기에 모인다.
alter table posts add column links jsonb not null default '[]';
