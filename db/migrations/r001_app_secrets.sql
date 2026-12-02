-- (배포용 전용 마이그레이션은 r 로 시작한다. 원본의 숫자 마이그레이션과 이름이 겹치지 않게)
-- 환경변수로 주지 않은 값(가입 코드, 푸시 알림 VAPID 키)을 앱이 처음 쓸 때 만들어 여기에 보관한다.
create table app_secrets (
  key        text primary key,
  value      text not null,
  created_at timestamptz not null default now()
);
