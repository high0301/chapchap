/*
  방문자 설정 중 서버·설정 화면이 같이 쓰는 값. (DB 접근은 lib/visitor.ts)
*/

/** 방문자에게 열어 줄 수 있는 메뉴. 홈은 항상 열리고, 캐릭터·설정·투두는 회원만 쓴다. */
export const VISITOR_SECTIONS = [
  { key: "profile", label: "Profile", href: "/profile" },
  { key: "log", label: "Log", href: "/log" },
  { key: "gallery", label: "Gallery", href: "/gallery" },
  { key: "documents", label: "Documents", href: "/documents" },
  { key: "board", label: "Archive", href: "/board" },
  { key: "world", label: "World", href: "/world" },
] as const;

export type VisitorSection = (typeof VISITOR_SECTIONS)[number]["key"];

export const isVisitorSection = (v: unknown): v is VisitorSection => VISITOR_SECTIONS.some((s) => s.key === v);

export type VisitorSettings = {
  /** 방문자 코드. null 이면 방문자를 받지 않는다. */
  code: string | null;
  /** 방문자가 볼 수 있는 메뉴 종류. 배포용에서는 spaceIds 에 든 게시판의 종류로 정해진다. */
  sections: VisitorSection[];
  /** 배포용: 방문자에게 열어 둔 게시판(space) id (visitor_spaces) */
  spaceIds: number[];
  /** 갤러리에서 가리기 해 둔 게시물도 보여 줄지 */
  showBlurred: boolean;
};

export const VISITOR_CODE_MIN = 4;
export const VISITOR_CODE_MAX = 64;

/** 사이드바 등에서 화면에 넘기는 방문자 정보. 회원이면 null. */
export type VisitorView = { sections: VisitorSection[] } | null;
