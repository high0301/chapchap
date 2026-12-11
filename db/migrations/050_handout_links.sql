-- 핸드아웃에 거는 링크 [{ label, url }]. 팝업의 설명 아래에 카드로 붙는다.
alter table log_handouts add column links jsonb not null default '[]';
