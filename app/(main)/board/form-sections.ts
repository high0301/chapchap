import type { PageSection } from "@/app/components/section-nav";

/**
 * 아카이브 글쓰기·수정 화면 위에 붙는 칸 이동 탭. id 는 board-form.tsx 의 칸과 맞춘다.
 * 비밀글 칸은 켜 두었을 때만 있다. 화자 칸은 대화를 붙여 넣어야 생기고 대화 칸 바로 아래라 따로 두지 않는다.
 */
export function boardFormSections({ secret, thumb }: { secret: boolean; thumb: boolean }): PageSection[] {
  return [
    { id: "board-title", label: "제목" },
    ...(thumb ? [{ id: "board-thumb", label: "섬네일" }] : []),
    { id: "board-category", label: "카테고리 · 태그" },
    { id: "board-links", label: "링크" },
    { id: "board-logs", label: "로그" },
    { id: "board-format", label: "형식" },
    { id: "board-chat", label: "대화" },
    ...(secret ? [{ id: "board-secret", label: "비밀글" }] : []),
  ];
}
