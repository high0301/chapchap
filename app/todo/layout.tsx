import type { Metadata } from "next";
import { EmojiAutocomplete } from "@/app/components/emoji-autocomplete";

// 투두는 사이트 메뉴(사이드바) 밖의 전체 화면 페이지다.
// (app/todo.webmanifest/route.ts 의 manifest 를 연결한다.)
// 이 아래 페이지에서 홈 화면에 추가하면 사이트 전체가 아니라 투두만 따로 열리는 앱이 된다.
export const metadata: Metadata = {
  title: "할 일",
  manifest: "/todo.webmanifest",
  icons: { apple: "/icons/todo/180" },
  appleWebApp: { capable: true, title: "할 일", statusBarStyle: "default" },
};

export default function TodoLayout({ children }: LayoutProps<"/todo">) {
  return (
    // 바깥 틀은 스크롤하지 않는다. 스크롤은 안쪽(목록, 편집 화면 본문)에서만 생긴다.
    <div className="relative flex h-dvh flex-col overflow-hidden">
      {children}
      <EmojiAutocomplete />
    </div>
  );
}
