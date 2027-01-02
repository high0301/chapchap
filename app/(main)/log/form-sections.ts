import type { PageSection } from "@/app/components/section-nav";

/**
 * 로그 작성·수정 화면 위에 붙는 칸 이동 탭. id 는 log-form.tsx 와 수정 화면의 칸(SectionAnchor)과 맞춘다.
 * 보이지 않는 칸(스크립트·BGM 은 만든 사람만, 비밀글은 켜 두었을 때만)은 탭에서도 뺀다.
 */
export function logFormSections({ script, secret, bgm, thumb }: { script: boolean; secret: boolean; bgm: boolean; thumb: boolean }): PageSection[] {
  return [
    { id: "log-basic", label: "Date · Title" },
    ...(thumb ? [{ id: "log-thumb", label: "Thumbnail" }] : []),
    { id: "log-layout", label: "Layout" },
    { id: "log-characters", label: "Characters" },
    { id: "log-category", label: "Category" },
    { id: "log-previous", label: "Previous Log" },
    ...(script ? [{ id: "log-script", label: "Script" }] : []),
    ...(secret ? [{ id: "log-secret", label: "Secret" }] : []),
    ...(bgm ? [{ id: "log-bgm", label: "BGM" }] : []),
  ];
}
