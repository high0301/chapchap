-- 글과 함께 굴린 주사위 결과. 서버에서 굴려 저장하며 이후 수정할 수 없다.
-- 형식: {"notation": "2d6+1d20", "groups": [{"sides": 6, "rolls": [3, 5]}, ...], "total": 25}
alter table posts add column dice jsonb;

-- 본문이 비어 있어도 주사위가 있으면 글로 인정한다 (삭제된 글은 본문을 비우므로 제외).
alter table posts add constraint posts_body_or_dice
  check (deleted_at is not null or char_length(btrim(body)) > 0 or dice is not null);
