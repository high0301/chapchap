# 찹찹 (chapchap)

**두 사람이 함께 쓰는 1차창작 개인 홈페이지**

1차창작 캐릭터와 세계관, 함께 나눈 이야기를 두 사람이 같이 모아 두는 홈페이지입니다. 내 사이트를 하나 만들어, 함께 쓸 사람과 같이 쓰면 됩니다.
실시간 RP 게시판(실시간이지만 PBP용으로 사용 가능), 캐릭터 프로필, 갤러리, 문서(PDF·txt), 대화 백업(아카이브), 세계관 설정(월드), 함께 쓰는 투두가 들어 있습니다.

> 이 코드는 **재배포할 수 없습니다.** 내 사이트로 만들어 쓰는 것은 자유이지만, 코드를 복제해 다른 곳에 다시 올리거나 공유하면 안 됩니다.
> 자세한 내용은 맨 아래 [라이선스와 재배포 금지](#라이선스와-재배포-금지)를 읽어 주세요.

## 목차

- [예제 사이트](#예제-사이트)
- [내 사이트 만들기](#내-사이트-만들기-코딩-지식-필요-없음)
- [사이트 사용법](#사이트-사용법)
- [알아 둘 것](#알아-둘-것)
- [고급: 직접 운영하기](#고급-직접-운영하기)
- [사용한 무료 리소스](#사용한-무료-리소스)
- [코드 개선에 참여하기](#코드-개선에-참여하기)
- [라이선스와 재배포 금지](#라이선스와-재배포-금지)

## 예제 사이트

만들기 전에 예제 사이트에서 먼저 써 볼 수 있습니다: **<https://chapchap-example.up.railway.app/>**

| 체험 방법 | 넣을 값 |
| --- | --- |
| 사이트 체험 (로그인) | ID `test` / PW `1234567890` |
| 방문자 체험 (로그인 화면의 ‘방문자’) | 코드 `1234` |

## 내 사이트 만들기 (코딩 지식 필요 없음)

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/YniYdP?referralCode=OsEv3R&utm_medium=integration&utm_source=template&utm_campaign=generic)

1. 위 **Deploy on Railway** 버튼을 누르고 GitHub 계정으로 Railway 에 로그인합니다.
2. **Deploy** 를 누릅니다. 데이터베이스와 사이트가 함께 만들어집니다(3~5분).
3. Railway 화면에서 사이트 서비스(chapchap)를 누르고 **Settings → Networking → Generate Domain** 을 눌러 주소를 만듭니다. `무작위이름.up.railway.app` 같은 주소가 생깁니다. ([주소 바꾸기](#사이트-주소-바꾸기) 참고)
4. 그 주소로 들어가 **회원가입** 합니다. **첫 번째 가입자가 사이트 주인**이 됩니다. 그다음 **두 번째로 가입하는 사람**이 사이트를 함께 쓰고 관리하게 됩니다.
5. 사이트의 **Settings** 에서 사이트 제목, 홈 화면, 테마 색, 로고를 정합니다. ([사이트 사용법](#사이트-사용법) 참고)
6. **Settings** 의 **초대 코드**와 사이트 주소를 함께 쓸 사람에게 알려 줍니다. 그 사람은 회원가입 화면에서 코드를 넣고 가입합니다.

푸시 알림 키, 초대 코드 같은 값은 사이트가 알아서 만듭니다. 초대 코드는 Settings 에서 고칠 수 있습니다.

### 사이트 주소 바꾸기

**Generate Domain** 으로 만든 주소는 앞부분을 원하는 이름으로 바꿀 수 있습니다.

1. Railway 에서 사이트 서비스(chapchap) → **Settings → Networking** 으로 갑니다.
2. **Public Networking** 에 보이는 주소 옆의 연필(수정) 버튼을 누릅니다.
3. 앞부분을 원하는 이름으로 고치고 저장합니다. 예: `our-story` → `our-story.up.railway.app`
   - 영어 소문자·숫자·`-` 만 쓸 수 있고, 다른 사람이 이미 쓰는 이름은 쓸 수 없습니다.

내가 가진 도메인(예: `example.com`)을 쓰고 싶으면 같은 화면의 **Custom Domain** 을 누르고, Railway 가 알려 주는 DNS 값(CNAME 등)을 도메인을 산 곳의 설정에 넣습니다.

> 주소를 바꾸면 예전 주소는 더 이상 열리지 않습니다. 모두 새 주소에서 **다시 로그인**해야 하고, 휴대폰 홈 화면에 추가한 앱과 푸시 알림도 새 주소에서 다시 추가·허용해야 합니다. 사이트를 쓰기 시작하기 전에 정해 두는 것이 좋습니다.

## 사이트 사용법

### 메뉴

왼쪽 사이드바의 메뉴는 **Settings → 메뉴** 에서 고르고, 이름과 순서를 바꿀 수 있습니다.
같은 종류의 게시판을 여러 개 만들 수도 있습니다(예: 로그 게시판을 작품마다 하나씩).

| 메뉴 | 하는 일 |
| --- | --- |
| **Link Preview** | 사이트 주소를 메신저·SNS 에 올렸을 때 나오는 미리보기 그림. 1200×630 으로 잘립니다. 올리지 않으면 홈 대표 이미지, 그것도 없으면 홈 화면 아이콘을 씁니다. |
| **Home** | 사이트 첫 화면. 대제목·문구·디데이와 글·이미지·링크 카드를 원하는 자리에 놓습니다. |
| **Profile** | 캐릭터 두 명을 나란히 놓고 보여 줍니다. 캐릭터의 간략한 프로필도 작성해서 노출시킬 수 있습니다. |
| **Log** | 실시간 RP 게시판(실시간이지만 PBP용으로 사용 가능). 게시글을 만들고 쓸 캐릭터를 고르면, 두 사람이 쓰는 글이 채팅처럼 바로바로 올라옵니다. 주사위 굴리기, 책갈피·메모, 내보내기(PDF)를 쓸 수 있습니다. |
| **Gallery** | 이미지를 올리고 태그·로그별로 모아 봅니다. 이모지로 반응을 남깁니다. |
| **Documents** | PDF 나 txt 를 올리거나 직접 글을 씁니다. PDF 는 사이트에서 바로 읽고 안에서 글자를 찾을 수 있습니다. 쪽마다 북마크(책갈피)를 꽂고 메모를 남길 수 있고, 오른쪽 목록에서 북마크·메모를 누르면 그 쪽으로 바로 넘어갑니다. txt 는 줄마다 메모를 답니다. |
| **Archive** | 카카오톡·트위터에서 주고받은 대화를 붙여 넣으면 말풍선 게시물로 백업합니다. 카테고리·태그·댓글·메모를 붙입니다. |
| **World** | 세계관 설정·인물·기록을 남깁니다. 중요도와 분류를 정하고, 글끼리 연결해 연관성 보드로 봅니다. |
| **Todo** | 화면 오른쪽 아래 버튼. 두 사람이 나란히 쓰는 할 일 목록이고, 캐릭터가 대사·소리·파티클로 반응합니다. 홈 화면에 따로 추가할 수 있습니다. (PC, 모바일 둘 다 가능) |

화면 왼쪽 아래에 떠 있는 메뉴 버튼에는 **Characters**(캐릭터), **Settings**, 알림·효과음 켜기, 로그아웃이 있습니다.
로그·프로필에서 쓰는 캐릭터는 **Characters** 에서 만들고 고칩니다.

### Settings (공용 설정)

왼쪽 아래 메뉴 버튼 → **Settings** 의 **공용 설정**은 회원 모두에게 똑같이 적용됩니다.

| 항목 | 하는 일 |
| --- | --- |
| **Site** | 사이트 제목, 사이트 설명(링크 미리보기에 나오는 소개), 홈 메인 카드의 대제목·문구, 디데이 시작일, 테마 색(바탕·글자색은 프리셋 또는 직접 고르기, 버튼·고른 탭·형광펜에 쓰는 포인트 색) |
| **Home** | 메인 카드 모양, 배경 이미지(흐림·가리기), 대표 이미지, 홈 카드 배치. 카드는 끌어서 원하는 칸에 놓고, 오른쪽 아래 손잡이로 크기를 바꾸고, 카드를 눌러 내용과 글 정렬(가로·세로)을 고칩니다. |
| **Logo** | 사이드바와 아이콘에 쓰는 로고 이미지 |
| **메뉴** | 사이드바에 보일 게시판, 이름, 순서. 게시판 더하기·지우기 |
| **초대 코드** | 회원가입에 필요한 코드. 직접 정할 수도 있습니다. |
| **Public Site** | 사이트 공개 여부. **비공개**(기본)면 회원으로 로그인하거나 방문자 코드를 넣어야만 접속할 수 있습니다. **공개**면 로그인이나 코드 없이 누구나 방문자와 같은 권한(아래 Visitor 에서 열어 둔 게시판만 읽기·이모지 반응)으로 사이트 이용이 가능합니다. 이때 회원은 왼쪽 아래 메뉴 버튼의 **Login** 으로 로그인합니다. 다시 비공개로 바꾸면 코드 없이 들어와 있던 사람은 모두 나가게 됩니다. |
| **Visitor** | 방문자 코드. 정해 두면 로그인 화면의 ‘방문자’ 에서 코드로 들어와, 열어 둔 게시판의 글을 **읽고 이모지 반응만** 남길 수 있습니다. 열어 둘 게시판은 하나씩 고릅니다(같은 종류라도 따로). 코드를 바꾸거나 비우면 들어와 있던 방문자는 모두 나가게 됩니다. |
| **Secret Posts** | 비밀글 기능. 켜 두면 글쓰기·수정 화면에 **비밀글** 칸이 나타납니다. 비밀글은 사이트 관리자(먼저 가입한 두 사람)만 항상 볼 수 있고, 다른 사람에게는 "비밀글입니다" 로만 보입니다. 비밀번호를 정해 두면 방문자 등 다른 사람도 그 비밀번호를 넣어 열람할 수 있습니다. 기능을 꺼도 이미 비밀글로 둔 글은 그대로 비밀글로 남습니다. |
| **커스텀 이모지** | 반응과 글에 쓰는 이모지를 올립니다. 글을 쓸 때 `:` 를 치면 고를 수 있습니다. |
| **Version** | 지금 버전과 새 버전 알림 |

### 홈 화면에 추가하기 (앱처럼 쓰기)

사이트 자체를 홈 화면에 추가하면 주소창 없이 앱처럼 열립니다. PC 와 모바일 모두 됩니다.

- **PC (Chrome·Edge)**: 주소창 오른쪽의 설치 버튼(또는 메뉴 → "앱 설치")을 누릅니다. 바탕화면·시작 메뉴에서 열 수 있습니다.
- **안드로이드 (Chrome)**: 메뉴 → "홈 화면에 추가" 또는 "앱 설치"를 누릅니다.
- **아이폰 (Safari)**: 공유 버튼 → "홈 화면에 추가"를 누릅니다.
- 투두는 사이트와 따로 하나 더 추가할 수 있습니다. 투두 화면에서 같은 방법으로 추가하면 됩니다.

### 알림

- 왼쪽 아래 메뉴 버튼의 `Alarm` 을 눌러 켭니다. 상대가 글을 쓰면 알림이 오고, 그 로그를 보고 있는 중이면 띄우지 않습니다.
  아이폰(iOS 16.4 이상)은 Safari 에서 "홈 화면에 추가" 로 설치한 뒤, 설치한 앱 안에서 켜야 합니다.

## 알아 둘 것

- **요금**: Railway 는 쓴 만큼 요금이 나옵니다(이 사이트는 대개 월 5달러 안팎). 무료 체험 크레딧이 끝나면 결제 수단을 등록해야 합니다.
- **백업**: Railway 의 Postgres 서비스 → **Backups** 에서 일간 백업을 켜 두세요(기본은 꺼져 있습니다). 이 백업 기능은 Railway 의 **Pro 요금제**부터 쓸 수 있습니다.
- **비밀번호를 잊었을 때**: 로그인 화면의 "비밀번호 찾기"에서 초대 코드로 재설정합니다.
  주인이 로그인하지 못해 코드를 볼 수 없다면, Railway 사이트 서비스의 **Variables** 에 `SIGNUP_CODE` 를 원하는 값으로 추가하고 그 값으로 재설정하세요.
- **업데이트**: 새 버전이 나오면 사이트 **Settings** 맨 아래 **Version** 과 Railway 프로젝트 화면에 알림이 뜹니다. 저절로 바뀌지는 않으니 알림이 보이면 직접 적용하세요. 데이터는 그대로 남습니다.
  적용하기 전에 Postgres → **Backups** 에 백업이 있는지 확인해 두면 안전합니다.

## 고급: 직접 운영하기

Railway 버튼 대신 직접 설정하거나, 코드를 고쳐 보려는 사람을 위한 내용입니다.

> 아래 명령과 설정에서 `<사용자 이름>` 처럼 꺾쇠(`<`, `>`)로 감싼 부분은 **꺾쇠까지 지우고** 실제 값만 적습니다.

### 로컬 개발

Node.js 22 이상과 Docker 가 필요합니다.

```bash
cp .env.example .env.local        # DATABASE_URL 만 있으면 된다
npm install
npm run db:up                     # Postgres (127.0.0.1:5434)
npm run db:migrate
npm run dev                       # http://localhost:3000, 시작 전에 밀린 마이그레이션을 자동 적용
```

- 첫 가입자는 초대 코드 없이 `/signup` 에서 가입합니다. 명령으로 만들 수도 있습니다: `npm run user:create -- <사용자 이름> <표시 이름>`
- 비밀번호만 재설정: `npm run user:reset-password -- <사용자 이름>` (기존 로그인은 모두 끊깁니다)
  - `<`, `>` 는 빼고 적습니다. 사용자 이름은 영어 소문자·숫자·`_` 로 3~32자, 표시 이름은 사이트에 보일 이름입니다. 표시 이름에 띄어쓰기가 있으면 따옴표(`"`)로 감쌉니다.
- 확인: `npm run typecheck`, `npm run lint`, `npm run build`

### Railway 에 손으로 배포

1. Railway 프로젝트에 **PostgreSQL** 을 추가합니다.
2. 이 저장소로 서비스를 추가합니다. `railway.json` 에 따라 `Dockerfile` 로 빌드되고, 헬스체크(`/api/health`)·레플리카 1·슬립 끔이 자동으로 설정됩니다. 시작할 때 마이그레이션도 자동으로 돕니다.
3. 앱 서비스 **Variables** 에 `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` 하나만 넣으면 됩니다. 나머지는 선택입니다.

   | 이름 | 비워 두면 |
   | --- | --- |
   | `SIGNUP_CODE` | 앱이 초대 코드를 만들어 Settings 에 보여 줍니다 (넣으면 그 값을 쓰고 앱에서 못 바꿈) |
   | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | 앱이 처음 쓸 때 만들어 DB 에 저장합니다 |
   | `VAPID_SUBJECT` | `https://<Railway 공개 도메인>` |
   | `CLIENT_IP_HEADER` | Railway 에서는 `x-real-ip`, 그 밖에서는 `x-forwarded-for` |

4. Networking → 도메인을 만들고, Postgres → Backups 에서 일간 백업을 켭니다.

## 사용한 무료 리소스

이 사이트는 아래 무료 리소스를 씁니다. 각 리소스는 **그 리소스의 라이선스**를 따릅니다.
(맨 아래의 재배포 금지는 이 프로젝트가 직접 만든 코드와 디자인에 대한 것이고, 아래 리소스의 라이선스를 바꾸지 않습니다.)

### 폰트·이미지·소리

| 리소스 | 쓰는 곳 | 라이선스 |
| --- | --- | --- |
| [Pretendard](https://github.com/orioncactus/pretendard) (길형진) | 사이트 기본 글꼴 (`public/fonts`) | SIL Open Font License 1.1 |
| [Lucide](https://lucide.dev) | 아이콘 | ISC |
| [GrafxKid — Mini FX, Items & UI](https://grafxkid.itch.io/mini-fx-items-ui) | 투두 캐릭터를 누를 때 나오는 도트 파티클 (`public/particles`) | CC0 1.0 |
| [Mixkit](https://mixkit.co/free-sound-effects/) — Single book paging, Message pop alert, Dry pop up notification alert, Water bubble, Egg bubble pop, Game ball tap | 목록을 열 때·투두 캐릭터를 누를 때의 효과음 (`public/sfx`) | Mixkit Sound Effects Free License |
| [Pixabay](https://pixabay.com/sound-effects/) — Soft pop SFX (OxidVideos), Clean Minimal Pop (DRAGON-STUDIO), Bubble Pop 06 (Universfield) | 투두 캐릭터 효과음 (`public/sfx`) | Pixabay Content License |

### 라이브러리

| 라이브러리 | 하는 일 | 라이선스 |
| --- | --- | --- |
| [Next.js](https://nextjs.org), [React](https://react.dev) | 사이트 뼈대 | MIT |
| [Tailwind CSS](https://tailwindcss.com), [tailwind-merge](https://github.com/dcastil/tailwind-merge), [clsx](https://github.com/lukeed/clsx), [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | 스타일 | MIT |
| [shadcn/ui](https://ui.shadcn.com), [Radix UI](https://www.radix-ui.com) | 버튼·다이얼로그 같은 화면 컴포넌트 | MIT |
| [class-variance-authority](https://github.com/joe-bell/cva) | 컴포넌트 모양 나누기 | Apache-2.0 |
| [Anime.js](https://animejs.com) | 움직임 | MIT |
| [Swiper](https://swiperjs.com) | 넘겨 보기 | MIT |
| [react-pdf](https://github.com/wojtekmaj/react-pdf), [PDF.js](https://mozilla.github.io/pdf.js/) | PDF 보기 | MIT, Apache-2.0 |
| [@react-pdf/renderer](https://react-pdf.org) | 로그를 PDF 로 내보내기 | MIT |
| [react-dropzone](https://react-dropzone.js.org) | 파일 끌어 놓기 | MIT |
| [RPG Dice Roller](https://dice-roller.github.io/documentation/) | 주사위 | MIT |
| [sharp](https://sharp.pixelplumbing.com) | 이미지 줄이기·변환 | Apache-2.0 |
| [Postgres.js](https://github.com/porsager/postgres) | 데이터베이스 연결 | Unlicense |
| [web-push](https://github.com/web-push-libs/web-push) | 휴대폰 푸시 알림 | MPL-2.0 |
| [TypeScript](https://www.typescriptlang.org), [ESLint](https://eslint.org) | 개발 도구 | Apache-2.0, MIT |

## 코드 개선에 참여하기

버그를 찾았거나 고치고 싶은 곳이 있으면 GitHub 의 **Fork** 로 작업한 뒤 **Pull Request(PR)** 를 보내 주세요. 확인해 보고 반영하겠습니다.

1. 이 저장소 오른쪽 위의 **Fork** 를 눌러 내 계정으로 복사합니다.
2. 내 Fork 에서 새 브랜치를 만들어 고칩니다. ([로컬 개발](#로컬-개발) 참고)
3. `npm run typecheck`, `npm run lint`, `npm run build` 가 통과하는지 확인합니다.
4. 내 Fork 에서 **Pull Request** 를 열어 이 저장소로 보냅니다. 무엇을 왜 바꿨는지 적어 주세요.

- PR 을 모두 반영하지는 못할 수 있습니다. 반영할지는 확인한 뒤 정합니다.
- PR 로 보낸 코드는 이 프로젝트에 들어가는 데 동의한 것으로 보고, 아래 라이선스를 똑같이 따릅니다.
- Fork 는 PR 을 보내기 위한 작업 공간으로만 써 주세요. Fork 한 코드를 따로 배포하거나 다른 서비스로 내면 안 됩니다.

## 라이선스와 재배포 금지

Copyright © 찹쌀떡/에크리스. All rights reserved.

이 저장소는 누구나 볼 수 있게 공개되어 있지만 **오픈 소스 라이선스로 배포하는 것이 아닙니다.** 코드와 디자인의 저작권은 제작자에게 있습니다.

**할 수 있는 것**

- 위 **Deploy on Railway** 버튼이나 [고급: 직접 운영하기](#고급-직접-운영하기)의 방법으로 **자기 사이트를 만들어 쓰는 것**
- 자기 사이트에서 쓰려고 설정을 바꾸는 것
- [코드 개선에 참여하기](#코드-개선에-참여하기)처럼 Fork 해서 PR 을 보내는 것

**할 수 없는 것**

- 코드의 전부나 일부를 복사하거나 고쳐서 **다른 곳에 다시 공개하거나 공유하는 것** (다른 저장소, 다른 배포 템플릿, 파일 공유 등)
- 이 코드나 이를 고친 코드를 **팔거나**, 다른 사람에게 제공하는 서비스로 만드는 것
- 이 저장소의 저작권 표시를 지우는 것

위에서 허락하지 않은 쓰임이 필요하면 GitHub 이슈로 먼저 물어봐 주세요.
