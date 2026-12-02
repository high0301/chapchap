-- 캐릭터 삭제: 이미 쓴 글은 이름/이미지를 그대로 보여 주도록 행은 남기고 숨긴다.
alter table characters add column deleted_at timestamptz;
