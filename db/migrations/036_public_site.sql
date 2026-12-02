-- 공개 사이트: Settings 에서 "공개"로 두면 로그인·방문자 코드 없이도 방문자와 같은 권한으로 둘러본다.
-- (켜고 끄는 값은 site_settings.data 의 publicSite)
-- 공개일 때 코드 없이 들어온 사람이 반응을 달거나 비밀글을 열면 그때 방문자 접속을 하나 만들어 준다.
-- 그 접속을 표시해 두었다가 다시 비공개로 바꾸면 끊는다. (코드로 들어온 방문자는 그대로 둔다)
alter table visitors add column via_public boolean not null default false;
