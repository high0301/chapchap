import "server-only";
import type { TransactionSql } from "postgres";

// 같은 로그에 대한 쓰기를 직렬화해서 rev 순서 = 커밋 순서가 되게 한다.
// 그래야 클라이언트가 "rev > 마지막으로 본 rev" 로 재동기화할 때 빠지는 글이 없다.
// 스크립트 진행(log_scripts.state)도 같은 잠금 안에서 바꿔, 두 사람이 동시에 불러도 같은 줄이 두 번 나오지 않는다.
const LOCK_NS = 7001;

export async function lockLog(tx: TransactionSql, logId: number) {
  await tx`select pg_advisory_xact_lock(${LOCK_NS}, ${logId})`;
}
