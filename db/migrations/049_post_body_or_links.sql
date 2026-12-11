-- 링크만 건 글도 된다: 본문·주사위·링크 중 하나는 있어야 한다.
alter table posts drop constraint posts_body_or_dice;
alter table posts add constraint posts_body_or_dice
  check (deleted_at is not null or char_length(btrim(body)) > 0 or dice is not null or links <> '[]');
