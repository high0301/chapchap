import { currentVersion, newerVersion } from "@/lib/update-check";

/** 지금 버전, 그리고 공개 저장소에 새 버전이 나와 있으면 업데이트 안내. */
export async function VersionInfo() {
  const newer = await newerVersion();
  return (
    <section className="mb-14 max-w-4xl border-t border-line pt-10">
      <h2 className="label-caps text-[13px] text-muted">Version</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">지금 버전은 v{currentVersion} 입니다.</p>
      {newer && (
        <div className="mt-6 rounded-md bg-wash px-5 py-4 text-sm leading-relaxed text-ink">
          <p className="font-semibold">새 버전 v{newer.version} 이 나왔습니다.</p>
          <p className="mt-1 text-xs text-muted">
            Railway 로 만든 사이트라면 Railway 프로젝트 화면의 업데이트 알림에서 적용하세요. 직접 서버를 운영한다면{" "}
            <a href={newer.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              저장소 README
            </a>{" "}
            의 업데이트 방법을 따르세요. 데이터는 그대로 남습니다.
          </p>
        </div>
      )}
    </section>
  );
}
