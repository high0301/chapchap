-- 문서·아카이브 글을 로그에 잇는다. 갤러리 이미지(gallery_image_logs)처럼 글 쪽에서 로그를 고르고,
-- 로그 화면에서는 이어진 문서·글을 모아 보여 준다.
create table document_logs (
  document_id integer not null references documents(id) on delete cascade,
  log_id      integer not null references logs(id) on delete cascade,
  primary key (document_id, log_id)
);
create index document_logs_log_idx on document_logs(log_id, document_id);

create table board_post_logs (
  post_id integer not null references board_posts(id) on delete cascade,
  log_id  integer not null references logs(id) on delete cascade,
  primary key (post_id, log_id)
);
create index board_post_logs_log_idx on board_post_logs(log_id, post_id);
