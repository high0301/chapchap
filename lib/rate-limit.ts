import "server-only";

// 단일 서버 인스턴스용 메모리 기반 고정 창 제한.
type Bucket = { count: number; resetAt: number };
const buckets = ((globalThis as { __rpRate?: Map<string, Bucket> }).__rpRate ??= new Map());

export function hit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  return { ok: b.count <= limit, retryAfterMs: b.resetAt - now };
}

export function reset(key: string) {
  buckets.delete(key);
}
