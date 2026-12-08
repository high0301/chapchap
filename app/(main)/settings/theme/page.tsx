import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getSiteSettings } from "@/lib/site-settings";
import { PageShell } from "@/app/components/page-shell";
import { ThemeEditor } from "./theme-editor";

// 배포용: 테마 세부 편집. Settings → 사이트 → 테마에서 들어온다. 회원 누구나 바꿀 수 있는 공용 설정이다.
export default function ThemeEditorPage() {
  return (
    <PageShell
      title="Theme"
      description="버튼·상자·입력칸·사이드바를 하나씩 고릅니다. 정하지 않은 값은 Settings 의 기본 테마를 따릅니다."
      actions={
        <Link href="/settings" className="text-xs text-muted hover:text-ink">
          ← Settings
        </Link>
      }
    >
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    </PageShell>
  );
}

async function Editor() {
  await requireUser();
  const { theme, home, homeBgVersion } = await getSiteSettings();
  // 견본 뒤에 깔아 볼 배경: Settings → Home 의 배경 이미지와 흐림·가리기 값
  const backdrop = homeBgVersion ? { url: `/site-asset/home_bg?v=${homeBgVersion}`, blur: home.bgBlur, dim: home.bgDim } : null;
  return <ThemeEditor initial={theme} backdrop={backdrop} />;
}
