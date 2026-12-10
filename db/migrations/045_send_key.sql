-- 로그 글쓰기 전송 키. 계정마다, PC 와 모바일(터치 기기)을 따로 고른다.
-- 'ctrl-enter': Ctrl+Enter 로 전송, Enter 는 줄바꿈 / 'enter': Enter 로 전송, Shift+Enter 줄바꿈
alter table users
  add column send_key_pc text not null default 'ctrl-enter' check (send_key_pc in ('ctrl-enter', 'enter')),
  add column send_key_mobile text not null default 'ctrl-enter' check (send_key_mobile in ('ctrl-enter', 'enter'));
