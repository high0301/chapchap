-- 커스텀 이모지 '크게 노출': 글 속에서 둘레 글자 크기와 상관없이 64x64 안에 맞춰 크게 보인다.
alter table custom_emojis add column big boolean not null default false;
