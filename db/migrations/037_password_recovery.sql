-- 비밀번호 재설정: 공용 가입 코드 대신 사람마다 따로 갖는 코드로 한다.
-- recovery_code: 개인 복구 코드. 가입·재설정 때와 Settings 에서 새로 받는다. 쓰면 새 코드로 바뀐다.
-- reset_code: 다른 회원(또는 super 계정)이 만들어 주는 1회용 재설정 코드. 1시간 뒤 만료된다.
-- 둘 다 sha256 해시만 저장한다.
alter table users
  add column recovery_code_hash   text,
  add column reset_code_hash      text,
  add column reset_code_expires_at timestamptz;
