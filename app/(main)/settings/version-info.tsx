import { currentVersion, newerVersion } from "@/lib/update-check";
import { ScrollToHash } from "./scroll-to-hash";

/** 새 버전이 없을 때 "업데이트 방법"에서 여는 저장소 (lib/update-check.ts 의 UPSTREAM_REPO 와 같다) */
const REPO_URL = "https://github.com/high0301/chapchap";

/**
 * 지금 버전, 새 버전 안내, Railway 업데이트 방법. 왼쪽 아래 버전 알림이 #version 으로 여기를 연다.
 * 업데이트 방법은 새 버전이 나와 있으면 펼쳐 두고, 아니면 접어 둔다.
 */
export async function VersionInfo() {
  const newer = await newerVersion();
  return (
    <section id="version" className="mb-14 max-w-4xl scroll-mt-6 border-t border-line pt-10">
      <ScrollToHash id="version" />
      <h2 className="label-caps text-[13px] text-muted">Version</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted">지금 버전은 v{currentVersion} 입니다.</p>
      {newer && (
        <div className="mt-6 rounded-md bg-wash px-5 py-4 text-sm leading-relaxed text-ink">
          <p className="font-semibold">새 버전 v{newer.version} 이 나왔습니다.</p>
          <p className="mt-1 text-xs text-muted">아래 순서대로 적용하세요. 저절로 바뀌지는 않습니다. 글·사진 등 데이터는 그대로 남습니다.</p>
        </div>
      )}
      <UpdateGuide open={!!newer} repoUrl={newer?.url ?? REPO_URL} />
    </section>
  );
}

const STEP = "flex gap-3";
const NUM = "flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-ink";

/** Railway 로 만든 사이트의 업데이트 순서 */
function UpdateGuide({ open, repoUrl }: { open: boolean; repoUrl: string }) {
  return (
    <details open={open} className="group mt-6 text-sm">
      <summary className="w-fit cursor-pointer text-[13px] font-medium text-ink select-none">
        업데이트 방법 (Railway)
      </summary>
      <ol className="mt-4 flex flex-col gap-4 text-xs leading-relaxed text-muted">
        <li className={STEP}>
          <span className={NUM}>1</span>
          <div>
            <p className="font-medium text-ink">먼저 백업을 확인합니다</p>
            <p>
              Railway 프로젝트에서 <b className="text-ink">Postgres</b> 서비스 → <b className="text-ink">Backups</b> 에 최근 백업이
              있는지 봅니다. 없으면 지금 하나 만들어 두세요. (백업 기능은 Railway Pro 요금제부터 쓸 수 있습니다)
            </p>
          </div>
        </li>
        <li className={STEP}>
          <span className={NUM}>2</span>
          <div>
            <p className="font-medium text-ink">Railway 프로젝트 화면에서 업데이트를 적용합니다</p>
            <p>
              railway.com 에 로그인해 이 사이트의 프로젝트를 열면 템플릿 업데이트 알림이 보입니다. 알림에서 업데이트를 적용하세요.
              Railway 의 업데이트는 직접 적용할 때만 반영됩니다. 알림이 바로 보이지 않으면 잠시 뒤에 프로젝트를 다시 열어 보세요.
            </p>
          </div>
        </li>
        <li className={STEP}>
          <span className={NUM}>3</span>
          <div>
            <p className="font-medium text-ink">새 배포가 끝날 때까지 기다립니다</p>
            <p>
              사이트 서비스 → <b className="text-ink">Deployments</b> 에서 새 배포가 끝나는지 봅니다. 보통 몇 분 걸립니다. 새 버전이
              시작될 때 데이터베이스 구조 변경도 자동으로 적용되니 따로 할 일은 없습니다. 배포 중에는 사이트가 잠깐 느리거나 열리지 않을 수
              있습니다.
            </p>
            <p className="mt-1">
              * 여기서 사이트 서비스란, 프로젝트 화면에서 <b className="text-ink">chapchap</b> 이라고 적혀 있는 쪽의 박스를 말합니다.
            </p>
          </div>
        </li>
        <li className={STEP}>
          <span className={NUM}>4</span>
          <div>
            <p className="font-medium text-ink">버전을 확인합니다</p>
            <p>
              이 화면을 새로 고쳐 위의 버전이 바뀌었는지 봅니다. 새 버전 알림은 길게는 한 시간쯤 남아 있을 수 있습니다.
            </p>
          </div>
        </li>
        <li className={STEP}>
          <span className={NUM}>!</span>
          <div>
            <p className="font-medium text-ink">문제가 생기면</p>
            <p>
              배포가 실패하면 Deployments 의 로그를 확인하세요. 데이터가 걱정되면 1단계의 백업으로 되돌릴 수 있습니다. 바뀐 내용은{" "}
              <a href={repoUrl} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
                저장소
              </a>
              에서 볼 수 있습니다. Railway 가 아니라 직접 서버를 운영한다면 저장소 README 의 &lsquo;직접 운영하기&rsquo;를 따르세요.
            </p>
          </div>
        </li>
      </ol>
    </details>
  );
}
