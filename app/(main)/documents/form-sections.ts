import type { PageSection } from "@/app/components/section-nav";

/**
 * 문서 수정 화면 위에 붙는 칸 이동 탭. id 는 document-edit-form.tsx 의 칸과 맞춘다.
 * 내용 칸은 txt·HTML 문서에만, 비밀글 칸은 켜 두었을 때만 있다.
 */
export function documentFormSections({ body, secret, thumb }: { body: boolean; secret: boolean; thumb: boolean }): PageSection[] {
  return [
    { id: "document-title", label: "제목" },
    ...(thumb ? [{ id: "document-thumb", label: "섬네일" }] : []),
    ...(body ? [{ id: "document-body", label: "내용" }] : []),
    { id: "document-logs", label: "로그" },
    ...(secret ? [{ id: "document-secret", label: "비밀글" }] : []),
  ];
}
