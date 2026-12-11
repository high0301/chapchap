import "server-only";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { sql } from "./db";

// Postgres LISTEN/NOTIFY 로 글 변경을 받아, 이 서버에 연결된 SSE 구독자에게 나눠준다.
// NOTIFY 는 트랜잭션 커밋 시점에만 전달되므로 "아직 커밋 안 된 글" 이 보이는 일이 없다.
//
// DB 재시작 등으로 LISTEN 연결이 조용히 죽는 경우가 있어서, 주기적으로 자기 자신에게
// probe 알림을 보내 보고 돌아오지 않으면 LISTEN 연결을 새로 만든다. 새로 붙을 때마다
// 모든 구독자에게 resync 를 보내 그 사이 놓친 변경을 클라이언트가 가져가게 한다.

export const CHANNEL = "log_events";
const PROBE_INTERVAL_MS = 15_000;
const PROBE_TIMEOUT_MS = 8_000;

/** meta: 글이 아닌 로그 부속물(채팅 페이지·핸드아웃)이 바뀌었다는 신호. 클라이언트가 목록을 다시 받는다. */
export type RealtimeMeta = "pages" | "handouts";
export type RealtimeEvent = { type: "change"; rev: number } | { type: "resync" } | { type: "meta"; what: RealtimeMeta };
type Listener = (e: RealtimeEvent) => void;

type State = {
  listeners: Map<number, Set<Listener>>;
  conn: postgres.Sql | null;
  ready: Promise<void> | null;
  probe: { id: string; sentAt: number } | null;
  watchdog: ReturnType<typeof setInterval> | null;
};
const state: State = ((globalThis as { __rpRealtime?: State }).__rpRealtime ??= {
  listeners: new Map(),
  conn: null,
  ready: null,
  probe: null,
  watchdog: null,
});

function broadcastResync() {
  state.listeners.forEach((set) => set.forEach((fn) => fn({ type: "resync" })));
}

function onPayload(payload: string) {
  let msg: { logId?: unknown; rev?: unknown; probe?: unknown; meta?: unknown };
  try {
    msg = JSON.parse(payload);
  } catch {
    return;
  }
  if (typeof msg.probe === "string") {
    if (state.probe?.id === msg.probe) state.probe = null;
    return;
  }
  if (typeof msg.logId === "number" && (msg.meta === "pages" || msg.meta === "handouts")) {
    const what = msg.meta;
    state.listeners.get(msg.logId)?.forEach((fn) => fn({ type: "meta", what }));
    return;
  }
  if (typeof msg.logId !== "number" || typeof msg.rev !== "number") return;
  const rev = msg.rev;
  state.listeners.get(msg.logId)?.forEach((fn) => fn({ type: "change", rev }));
}

function connect() {
  const old = state.conn;
  if (old) void old.end({ timeout: 1 }).catch(() => {});
  const conn = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  state.conn = conn;
  state.probe = null;
  state.ready = conn
    .listen(CHANNEL, onPayload, broadcastResync)
    .then(() => undefined)
    .catch((e) => {
      console.error("realtime: listen failed", e);
      state.ready = null;
      throw e;
    });
  return state.ready;
}

async function runWatchdog() {
  if (state.probe && Date.now() - state.probe.sentAt > PROBE_TIMEOUT_MS) {
    console.warn("realtime: probe lost, reconnecting LISTEN");
    connect().catch(() => {});
    return;
  }
  if (state.probe) return;
  const id = randomUUID();
  state.probe = { id, sentAt: Date.now() };
  // 실패해도(DB 다운) probe 가 돌아오지 않으니 다음 주기에 재연결된다.
  await sql`select pg_notify(${CHANNEL}, ${JSON.stringify({ probe: id })})`.catch(() => {});
}

function ensureListening() {
  if (!state.watchdog) {
    state.watchdog = setInterval(() => void runWatchdog(), PROBE_INTERVAL_MS);
    state.watchdog.unref?.();
  }
  return state.ready ?? connect();
}

export async function subscribe(logId: number, fn: Listener) {
  await ensureListening();
  let set = state.listeners.get(logId);
  if (!set) state.listeners.set(logId, (set = new Set()));
  const listeners = set;
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0 && state.listeners.get(logId) === listeners) state.listeners.delete(logId);
  };
}

/** 커밋되면 이 로그를 보고 있는 사람들에게 meta 신호를 보낸다. (트랜잭션 밖이면 바로) */
export async function notifyMeta(logId: number, what: RealtimeMeta) {
  await sql`select pg_notify(${CHANNEL}, ${JSON.stringify({ logId, meta: what })})`;
}
