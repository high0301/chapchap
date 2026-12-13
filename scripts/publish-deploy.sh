#!/usr/bin/env bash
# 배포용 레포에 release 의 "파일만" 올린다. 원본 레포의 커밋 기록(메시지·작성자·이메일)은 보내지 않는다.
#
#   scripts/publish-deploy.sh <배포용 레포 주소> <브랜치> [reset]
#
# - 배포용 브랜치가 없으면(또는 reset): 기록 없는 커밋 하나로 새로 시작한다 (reset 이면 강제로 덮어쓴다).
# - 있으면: 그 브랜치 끝 위에 지금 release 의 파일을 담은 커밋 하나를 더한다. 그래서 배포용 레포의 기록은
#   "v0.1.0", "v0.1.1" … 처럼 올린 버전만 이어지고, 이미 받아 간 사람도 그대로 업데이트할 수 있다 (강제 푸시 없음).
# - 파일이 바뀌지 않았으면 아무것도 올리지 않는다.
# 작성자는 high0301 계정(high0301@gmail.com)으로 둔다. .github·docs 폴더와 .gitignore 는 올리지 않는다 (토큰에 Contents 권한만 있으면 된다).
# docs 중 로그 스크립트 JSON 작성 가이드(docs/scripts/README.md)만 사용자용이라 올린다.
# script-builder 폴더(스크립트 만들기 페이지)는 따로 서비스하는 것이라 올리지 않는다.
set -euo pipefail

url="$1"
branch="$2"
reset="${3:-}"

export GIT_AUTHOR_NAME="high0301"
export GIT_AUTHOR_EMAIL="high0301@gmail.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME"
export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

# .github 폴더(원본 레포용 워크플로)는 빼고 올린다. 배포용 레포에선 쓰지 않고,
# 워크플로 파일을 푸시하려면 토큰에 Workflows 권한까지 줘야 해서다.
# docs 폴더(관리자용 문서)도 뺀다. master 를 머지하면 master 가 추적하는 docs 가 따라 들어올 수 있어서다.
# 그중 로그 스크립트 JSON 작성 가이드만 사용자에게 필요해서 다시 넣는다 (같은 폴더의 예제 등은 빼 둔다).
# script-builder 폴더도 뺀다. 스크립트 만들기 페이지는 따로 서비스한다.
# .gitignore 도 뺀다. 원본 레포 운영용 주석(문서·IDE 설정을 왜 빼는지 등)이 담겨 있어서다.
index="$(mktemp)"
trap 'rm -f "$index"' EXIT
GIT_INDEX_FILE="$index" git read-tree HEAD
GIT_INDEX_FILE="$index" git rm -r -q --cached --ignore-unmatch .github docs script-builder .gitignore
if guide="$(git rev-parse -q --verify "HEAD:docs/scripts/README.md")"; then
  GIT_INDEX_FILE="$index" git update-index --add --cacheinfo "100644,$guide,docs/scripts/README.md"
fi
tree="$(GIT_INDEX_FILE="$index" git write-tree)"
version="$(node -p "require('./package.json').version")"
message="v${version}"

parent=""
if [ "$reset" != "reset" ] && git ls-remote --exit-code --heads "$url" "$branch" >/dev/null; then
  git fetch --quiet --no-tags --depth=1 "$url" "refs/heads/${branch}"
  parent="$(git rev-parse FETCH_HEAD)"
  if [ "$(git rev-parse "${parent}^{tree}")" = "$tree" ]; then
    echo "배포용 레포가 이미 최신입니다 (${message})."
    exit 0
  fi
fi

if [ -n "$parent" ]; then
  commit="$(git commit-tree "$tree" -p "$parent" -m "$message")"
  git push --quiet "$url" "${commit}:refs/heads/${branch}"
else
  commit="$(git commit-tree "$tree" -m "$message")"
  git push --quiet --force "$url" "${commit}:refs/heads/${branch}"
fi
echo "배포용 레포에 ${message} 를 올렸습니다 (${commit})."
