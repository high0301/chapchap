-- 아카이브 게시물에 거는 링크 (원본 트윗·타래 주소 등).
-- [{ "label": 보여 줄 이름(비우면 주소), "url": http(s) 주소 }] 를 적은 순서대로. 최대 5개는 앱에서 지킨다.
alter table board_posts add column links jsonb not null default '[]';
