import "server-only";
import webpush from "web-push";
import { sql } from "./db";
import { vapidKeys, vapidSubject } from "./site-secrets";
import type { Post } from "./types";
import { scriptText } from "./export/shared";

let configured: Promise<string> | undefined;

/** 키를 설정하고 공개키를 돌려준다. 키가 없으면 lib/site-secrets 가 만들어 둔다. */
function configure() {
  configured ??= vapidKeys().then((k) => {
    webpush.setVapidDetails(vapidSubject(), k.publicKey, k.privateKey);
    return k.publicKey;
  });
  return configured.catch((e) => {
    configured = undefined;
    throw e;
  });
}

export async function vapidPublicKey() {
  return configure();
}

// 서버가 임의 주소로 요청을 보내지 않도록(SSRF) 알려진 푸시 서비스만 허용한다.
const PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

export function isAllowedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      PUSH_HOST_SUFFIXES.some((s) => url.hostname === s || url.hostname.endsWith("." + s))
    );
  } catch {
    return false;
  }
}

export async function notifyNewPost(post: Post, logTitle: string | null) {
  await configure();
  const subs = await sql<Subscription[]>`
    select id, endpoint, p256dh, auth from push_subscriptions where user_id <> ${post.authorId}`;
  if (subs.length === 0) return;

  const speaker = post.character?.name ?? "지문";
  const said = post.body.replace(/\s+/g, " ").trim();
  // 스크립트 대답은 "[@키워드] → 대답" 으로
  const body = post.script ? `${said} → ${scriptText(post.script).replace(/\s+/g, " ").trim()}` : said;
  const text = body.length > 120 ? body.slice(0, 120) + "…" : body;
  const dice = post.dice ? `[주사위 ${post.dice.notation} = ${post.dice.total}]` : "";
  const payload = JSON.stringify({
    title: logTitle || "새 글",
    body: `${speaker} · ${[dice, text].filter(Boolean).join(" ")}`,
    url: `/log/${post.logId}`,
    tag: `log-${post.logId}`,
  });
  await send(subs, payload);
}

/**
 * 문서(PDF·txt·HTML) 메모에 댓글이 달렸을 때. 메모를 단 사람과 그 메모에 먼저 댓글을 단 사람에게 보낸다(댓글 단 본인은 빼고).
 * 알림을 누르면 그 문서를 열고 메모 말풍선을 띄운다.
 */
export async function notifyMemoComment(c: {
  userId: number;
  documentId: number;
  memoId: number;
  commentId: number;
  /** "3쪽"(PDF) 또는 "3번째 줄"(txt) */
  place: string;
  title: string;
  body: string;
}) {
  await configure();
  const subs = await sql<Subscription[]>`
    select s.id, s.endpoint, s.p256dh, s.auth from push_subscriptions s
    where s.user_id <> ${c.userId}
      and s.user_id in (
        select author_id from document_memos where id = ${c.memoId}
        union
        select author_id from document_memo_comments where memo_id = ${c.memoId} and id <> ${c.commentId}
      )`;
  if (subs.length === 0) return;

  const [who] = await sql<{ display_name: string }[]>`select display_name from users where id = ${c.userId}`;
  const text = c.body.replace(/\s+/g, " ").trim();
  const payload = JSON.stringify({
    title: `${c.title} · ${c.place} 메모에 댓글`,
    body: `${who?.display_name ?? "누군가"} · ${text.length > 120 ? text.slice(0, 120) + "…" : text}`,
    url: `/documents/${c.documentId}?memo=${c.memoId}`,
    tag: `memo-${c.memoId}`,
  });
  await send(subs, payload);
}

/**
 * 아카이브 게시물에 댓글·메모·메모 댓글이 달렸을 때. 단 사람을 뺀 모두에게 보낸다.
 * 알림을 누르면 게시물을 열고, 메모 쪽이면 그 메모 말풍선을 띄운다.
 */
export async function notifyBoardActivity(a: {
  userId: number;
  postId: number;
  kind: "comment" | "memo" | "memoComment";
  memoId?: number;
  body: string;
}) {
  await configure();
  const subs = await sql<Subscription[]>`
    select id, endpoint, p256dh, auth from push_subscriptions where user_id <> ${a.userId}`;
  if (subs.length === 0) return;

  const [info] = await sql<{ title: string; display_name: string | null }[]>`
    select p.title, (select display_name from users where id = ${a.userId}) as display_name
    from board_posts p where p.id = ${a.postId}`;
  if (!info) return;
  const what = a.kind === "comment" ? "댓글" : a.kind === "memo" ? "새 메모" : "메모에 댓글";
  const text = a.body.replace(/\s+/g, " ").trim();
  const payload = JSON.stringify({
    title: `${info.title} · ${what}`,
    body: `${info.display_name ?? "누군가"} · ${text.length > 120 ? text.slice(0, 120) + "…" : text}`,
    url: a.memoId ? `/board/${a.postId}?memo=${a.memoId}` : `/board/${a.postId}#comments`,
    tag: a.memoId ? `board-memo-${a.memoId}` : `board-${a.postId}`,
  });
  await send(subs, payload);
}

type Subscription = { id: number; endpoint: string; p256dh: string; auth: string };

async function send(subs: Subscription[], payload: string) {
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 60 * 60, urgency: "high" },
        );
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await sql`delete from push_subscriptions where id = ${s.id}`;
        } else {
          console.error("push failed", status ?? e);
        }
      }
    }),
  );
}
