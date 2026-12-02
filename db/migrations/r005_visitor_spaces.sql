-- 배포용: 방문자에게 열어 줄 게시판을 종류(visitor_settings.sections)가 아니라 게시판(space)마다 고른다.
-- 같은 종류의 게시판이 여럿이면 그중 일부만 열 수 있다.
-- visitor_settings.sections 는 원본(master) 코드와 맞추려고 남겨 두고, 저장할 때 여기서 고른 게시판의 종류로 채운다.
create table visitor_spaces (
  space_id integer primary key references spaces(id) on delete cascade
);

-- 지금까지 열어 둔 종류의 게시판은 모두 열린 채로 옮긴다.
insert into visitor_spaces (space_id)
select s.id from spaces s, visitor_settings v
where v.id = 1 and s.kind = any(v.sections);
