import "server-only";
import postgres from "postgres";

type Global = typeof globalThis & { __rpSql?: postgres.Sql };

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    max: 10,
    onnotice: () => {},
    types: {
      // rev 같은 bigint 를 number 로 받는다 (2^53 이하만 쓰므로 안전).
      bigint: {
        to: 20,
        from: [20],
        serialize: (x: number) => String(x),
        parse: (x: string) => Number(x),
      },
    },
  });
}

// dev 의 HMR 로 커넥션 풀이 계속 늘어나지 않도록 전역에 하나만 둔다.
// 빌드 때는 DATABASE_URL 이 없으므로 첫 사용 시점에 만든다.
const g = globalThis as Global;
const get = () => (g.__rpSql ??= create());

export const sql = new Proxy((() => {}) as unknown as postgres.Sql, {
  apply: (_t, _this, args) => Reflect.apply(get() as unknown as (...a: unknown[]) => unknown, undefined, args),
  get: (_t, prop) => {
    const s = get();
    const v = Reflect.get(s, prop);
    return typeof v === "function" ? v.bind(s) : v;
  },
});
