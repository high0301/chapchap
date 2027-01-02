-- 아카이브 형식에 마스토돈을 더한다.
alter table board_posts drop constraint board_posts_format_check;
alter table board_posts add constraint board_posts_format_check check (format in ('kakao', 'twitter', 'mastodon', 'text'));
