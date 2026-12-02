-- 글 연결에 붙이는 키워드. 연결 한 쌍에 하나라서 양쪽 글에 같게 보인다. 연관성 보드의 선 가운데에 적힌다.
alter table world_links add column label text not null default '' check (char_length(label) <= 20);
