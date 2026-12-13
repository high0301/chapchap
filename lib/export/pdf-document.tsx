import "server-only";
import path from "node:path";
import { Fragment, type ReactNode } from "react";
import { Document, Font, Image, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { linkText } from "../board-links";
import { splitLinks } from "../chat-links";
import type { ChatItem, ChatSpeaker } from "../chat-parse";
import { CHAT_FORMATS } from "../chat-parse";
import type { LogDetail } from "../data";
import type { ExportHandout } from "../handouts";
import { dayKey, formatLogDate, formatShort, formatTime } from "../time";
import type { BoardComment, BoardLink, BoardMemo, BoardPost, Bookmark, Post } from "../types";
import { formatDice, formatScript, scriptText } from "./shared";

/**
 * pageName: 탭(채팅 페이지)으로 나뉜 로그의 한 탭만 담을 때 그 탭 이름
 * handouts: 끝에 붙일 핸드아웃 · handoutsOnly: 글 없이 핸드아웃만 담는 문서 (탭으로 나뉜 로그)
 */
export type PdfLog = LogDetail & { posts: Post[]; pageName?: string; handouts?: ExportHandout[]; handoutsOnly?: boolean };
/** 아카이브 글 한 건. memos·comments 는 담지 않을 때 빈 배열 */
export type PdfBoardPost = BoardPost & { items: ChatItem[]; speakers: ChatSpeaker[]; memos: BoardMemo[]; comments: BoardComment[] };

// 화면과 같은 Pretendard 를 넣는다. 쓰인 글자만 잘라 넣으므로(서브셋) 파일이 크지 않다.
// 파일 경로는 next.config.ts 의 outputFileTracingIncludes 로 배포본에도 함께 담긴다.
// (경로를 파일마다 통째로 적어야 빌드가 폴더 전체가 아닌 이 세 파일만 챙긴다)
Font.register({
  family: "Pretendard",
  fonts: [
    { src: path.join(process.cwd(), "node_modules/pretendard/dist/public/static/alternative/Pretendard-Regular.ttf"), fontWeight: 400 },
    { src: path.join(process.cwd(), "node_modules/pretendard/dist/public/static/alternative/Pretendard-SemiBold.ttf"), fontWeight: 600 },
    { src: path.join(process.cwd(), "node_modules/pretendard/dist/public/static/alternative/Pretendard-Bold.ttf"), fontWeight: 700 },
  ],
});

// 기본 하이픈 처리는 영어 기준이라 한글 낱말 중간에 '-' 를 넣는다.
// 낱말은 그대로 두고, 띄어쓰기 없이 긴 문자열(ㅋㅋㅋ…, 주소)만 아무 글자에서나 줄을 바꿀 수 있게 한다.
// (빈 문자열을 끼워 넣으면 끊는 자리에 하이픈이 붙지 않는다)
Font.registerHyphenationCallback((word) => (word.length > 12 ? [...word].flatMap((ch) => [ch, ""]) : [word]));

const INK = "#1d1d1f";
const INK_SOFT = "#3a3a3d";
const MUTED = "#6b6b70";
const LINE_SOFT = "#e3e3e6";
const WASH = "#f5f5f6";

const s = StyleSheet.create({
  page: {
    fontFamily: "Pretendard",
    fontSize: 10.5,
    color: INK,
    paddingTop: 56,
    paddingBottom: 64,
    paddingHorizontal: 60,
  },
  // 줄 간격은 Page 가 아니라 본문에 준다. 꼬리말이 물려받으면 안 된다 (Sheet 참고)
  // View 의 unitless lineHeight 는 그 View 의 fontSize 로 푼다 (없으면 기본 18). 그래서 글자 크기도 같이 준다.
  content: { fontSize: 10.5, lineHeight: 1.75 },
  label: { fontSize: 7.5, letterSpacing: 1.6, color: MUTED },
  date: { marginTop: 14, fontSize: 10, letterSpacing: 0.6, color: MUTED },
  title: { marginTop: 4, fontSize: 20, fontWeight: 700, lineHeight: 1.4 },
  cast: { marginTop: 10, fontSize: 9, color: INK_SOFT },
  rule: { marginTop: 20, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: INK },
  day: { flexDirection: "row", alignItems: "center", marginTop: 18, marginBottom: 4 },
  dayLine: { flex: 1, borderBottomWidth: 0.5, borderBottomColor: LINE_SOFT },
  dayText: { marginHorizontal: 10, fontSize: 8, color: MUTED, letterSpacing: 0.6 },
  post: { paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: LINE_SOFT },
  head: { flexDirection: "row", alignItems: "baseline" },
  name: { fontSize: 10, fontWeight: 600 },
  meta: { marginLeft: 6, fontSize: 7.5, color: MUTED },
  body: { marginTop: 2 },
  narration: { textAlign: "center", fontWeight: 700, paddingHorizontal: 24 },
  narrationMeta: { marginTop: 3, textAlign: "center", fontSize: 7.5, color: MUTED },
  dice: { marginTop: 3, fontSize: 9, fontWeight: 600, color: INK_SOFT },
  empty: { marginTop: 24, color: MUTED, textAlign: "center" },
  // 책갈피: 꽂힌 글 아래에 옅은 상자로 메모를 붙인다
  notes: { marginTop: 6, paddingVertical: 6, paddingHorizontal: 9, backgroundColor: WASH },
  note: { fontSize: 9, lineHeight: 1.65 },
  noteMeta: { fontSize: 7, color: MUTED },
  index: { marginTop: 4, marginBottom: 8, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: WASH },
  indexTitle: { fontSize: 7.5, letterSpacing: 1.2, color: MUTED, marginBottom: 3 },
  indexRow: { flexDirection: "row", fontSize: 8.5, lineHeight: 1.6, color: INK, textDecoration: "none" },
  indexTime: { width: 58, color: MUTED },
  indexName: { width: 60, fontWeight: 600 },
  indexText: { flex: 1 },
  // 아카이브: 메모 댓글은 메모 안에서 한 단 들여 쓴다
  memoComment: { marginTop: 3, paddingLeft: 8, borderLeftWidth: 1, borderLeftColor: LINE_SOFT },
  section: { marginTop: 28, marginBottom: 2, fontSize: 7.5, letterSpacing: 1.6, color: MUTED },
  comment: { paddingVertical: 7, borderBottomWidth: 0.5, borderBottomColor: LINE_SOFT },
  link: { color: INK, textDecoration: "underline" },
  postLinks: { marginTop: 6, fontSize: 9, lineHeight: 1.6 },
  handout: { paddingTop: 14, paddingBottom: 16, borderBottomWidth: 0.5, borderBottomColor: LINE_SOFT },
  handoutTitle: { fontSize: 13, fontWeight: 700, lineHeight: 1.4 },
  handoutImage: { marginTop: 8, maxHeight: 420, objectFit: "contain", objectPosition: "left" },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 60,
    right: 60,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: MUTED,
  },
});

const postAnchor = (id: number) => `post-${id}`;

/** 한 Page 에 담을 본문 분량 (대략의 글자 수, 5~6쪽). splitLong 참고 */
const PART_CHARS = 12_000;
/** 글·대화 한 줄마다 이름·시간·여백으로 더하는 분량 */
const ITEM_CHARS = 60;

/**
 * 책갈피에 달린 메모들. 메모 없이 꽂기만 했으면 꽂은 사람만 남긴다.
 * 상자 전체가 아니라 메모 하나하나를 쪽에서 나누지 않는다. 상자를 통째로 묶으면 한 쪽보다 길 때 아래가 잘린다.
 */
function BookmarkNotes({ bookmark, center }: { bookmark: Bookmark; center?: boolean }) {
  return (
    <View style={[s.notes, center ? { marginHorizontal: 24 } : {}]}>
      {bookmark.notes.length === 0 ? (
        <Text style={s.noteMeta}>
          책갈피 · {bookmark.createdByName ?? "알 수 없음"} · {formatShort(bookmark.createdAt)}
        </Text>
      ) : (
        bookmark.notes.map((n, i) => (
          <View key={n.id} style={i > 0 ? { marginTop: 4 } : {}} wrap={false}>
            <Text style={s.noteMeta}>
              {n.authorName ?? "알 수 없음"} · {formatShort(n.createdAt)}
            </Text>
            <Text style={s.note}>{n.body}</Text>
          </View>
        ))
      )}
    </View>
  );
}

function PostView({ post }: { post: Post }) {
  const time = `${formatTime(post.createdAt)}${post.editedAt ? " · 수정됨" : ""}`;
  const center = post.kind === "narration" ? { textAlign: "center" as const } : {};
  const dice = (
    <>
      {post.dice && <Text style={[s.dice, center]}>{formatDice(post.dice)}</Text>}
      {post.script && <Text style={[s.dice, center]}>{formatScript(post.script)}</Text>}
    </>
  );
  const bookmark = post.bookmark;

  if (post.kind === "narration") {
    return (
      <View id={postAnchor(post.id)} style={s.post}>
        {post.body !== "" && <Text style={s.narration}>{post.body}</Text>}
        {dice}
        <LinkList links={post.links} center />
        <Text style={s.narrationMeta}>{time}</Text>
        {bookmark && <BookmarkNotes bookmark={bookmark} center />}
      </View>
    );
  }
  return (
    <View id={postAnchor(post.id)} style={s.post}>
      {/* 이름만 쪽 끝에 홀로 남지 않도록 */}
      <View style={s.head} minPresenceAhead={28}>
        <Text style={s.name}>{post.character?.name ?? "알 수 없음"}</Text>
        <Text style={s.meta}>{time}</Text>
      </View>
      {post.body !== "" && <Text style={s.body}>{post.body}</Text>}
      {dice}
      <LinkList links={post.links} />
      {bookmark && <BookmarkNotes bookmark={bookmark} />}
    </View>
  );
}

/** 로그 글·핸드아웃에 건 링크: 이름(누르면 열림)과 주소 */
function LinkList({ links, center }: { links: BoardLink[]; center?: boolean }) {
  if (links.length === 0) return null;
  return (
    <View style={[s.postLinks, center ? { alignItems: "center" } : {}]}>
      {links.map((l, i) => (
        <Text key={i}>
          <Link src={l.url} style={s.link}>
            {linkText(l)}
          </Link>
          {l.label && <Text style={{ color: MUTED }}>  {l.url}</Text>}
        </Text>
      ))}
    </View>
  );
}

/** 로그 머리의 책갈피 목록. 줄을 누르면 그 글로 이동한다. */
function BookmarkIndex({ posts }: { posts: Post[] }) {
  return (
    <View style={s.index}>
      <Text style={s.indexTitle}>책갈피 {posts.length}</Text>
      {posts.map((p) => {
        const text = [p.body, p.dice && formatDice(p.dice), p.script && formatScript(p.script)].filter(Boolean).join(" ").replace(/\s+/g, " ");
        const notes = p.bookmark!.notes.length;
        return (
          <Link key={p.id} src={`#${postAnchor(p.id)}`} style={s.indexRow}>
            <Text style={s.indexTime}>{formatShort(p.createdAt)}</Text>
            <Text style={s.indexName}>{p.kind === "narration" ? "지문" : (p.character?.name ?? "")}</Text>
            <Text style={s.indexText}>
              {text.length > 34 ? `${text.slice(0, 34)}…` : text}
              {notes > 0 && `  · 메모 ${notes}`}
            </Text>
          </Link>
        );
      })}
    </View>
  );
}

/** 글 하나가 차지하는 대략의 분량 (splitLong 용) */
function postWeight(post: Post) {
  const notes = post.bookmark ? 40 + post.bookmark.notes.reduce((n, note) => n + note.body.length + 40, 0) : 0;
  return ITEM_CHARS + post.body.length + (post.dice ? 30 : 0) + (post.script ? 30 + scriptText(post.script).length : 0) + notes + post.links.length * 60;
}

function LogPages({ log, siteTitle }: { log: PdfLog; siteTitle: string }) {
  const title = log.pageName ? `${log.title ?? "무제"} · ${log.pageName}` : (log.title ?? "무제");
  const marked = log.posts.filter((p) => p.bookmark);
  const parts = splitLong(log.posts.length, (i) => postWeight(log.posts[i]));
  const handouts = log.handouts?.length ? (
    <Sheet key="handouts" footer={`${formatLogDate(log.logDate)} ${title}`}>
      {log.handoutsOnly && <LogHead log={log} title={title} siteTitle={siteTitle} />}
      <HandoutList handouts={log.handouts} />
    </Sheet>
  ) : null;
  if (log.handoutsOnly) return handouts;
  const sheets = parts.map(([start, end], part) => (
    <Sheet key={start} footer={`${formatLogDate(log.logDate)} ${title}`}>
      {part === 0 && (
        <>
          <LogHead log={log} title={title} siteTitle={siteTitle} />
          {marked.length > 0 && <BookmarkIndex posts={marked} />}

          {log.posts.length === 0 && <Text style={s.empty}>남겨진 글이 없습니다.</Text>}
        </>
      )}
      {log.posts.slice(start, end).map((p, j) => {
        const i = start + j;
        // 날짜 줄과 글을 View 로 한 번 더 감싸면 react-pdf 가 쪽 끝을 잘못 계산해 몇 쪽마다 글 하나가
        // 아래 여백·꼬리말을 넘어 잘렸다. 그래서 Fragment 로 나란히 둔다.
        return (
          <Fragment key={p.id}>
            {(i === 0 || dayKey(log.posts[i - 1].createdAt) !== dayKey(p.createdAt)) && (
              <View style={s.day} minPresenceAhead={40}>
                <View style={s.dayLine} />
                <Text style={s.dayText}>{dayKey(p.createdAt)}</Text>
                <View style={s.dayLine} />
              </View>
            )}
            <PostView post={p} />
          </Fragment>
        );
      })}
    </Sheet>
  ));
  return [...sheets, handouts];
}

function LogHead({ log, title, siteTitle }: { log: PdfLog; title: string; siteTitle: string }) {
  return (
    <>
      <Text style={s.label}>{siteTitle.toUpperCase()} · LOG</Text>
      <Text style={s.date}>{formatLogDate(log.logDate)}</Text>
      <Text style={s.title}>{title}</Text>
      {log.characters.length > 0 && <Text style={s.cast}>등장 · {log.characters.map((c) => c.name).join(", ")}</Text>}
      <View style={s.rule} />
    </>
  );
}

/** 공개한 핸드아웃: 제목, 그림, 설명(링크는 눌러서 연다) */
function HandoutList({ handouts }: { handouts: ExportHandout[] }) {
  return (
    <>
      <Text style={s.section}>HANDOUTS · {handouts.length}</Text>
      {handouts.map((h, i) => (
        <View key={i} style={s.handout}>
          {/* 제목만 쪽 끝에 홀로 남지 않도록 */}
          <View minPresenceAhead={60}>
            <Text style={s.handoutTitle}>{h.title}</Text>
            <Text style={s.noteMeta}>
              {h.createdByName ? `${h.createdByName} · ` : ""}
              {formatShort(h.updatedAt)}
            </Text>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image 에는 alt 가 없다 */}
          {h.image && <Image src={{ data: h.image, format: "jpg" }} style={s.handoutImage} />}
          {h.body !== "" && <Text style={{ marginTop: 8 }}>{linked(h.body)}</Text>}
          <LinkList links={h.links} />
        </View>
      ))}
    </>
  );
}

/**
 * 긴 본문은 여러 Page 로 나눈다. [시작, 끝) 범위들을 돌려준다.
 * react-pdf 는 쪽을 넘길 때마다 Page 에 남은 글 전체를 다시 배치해서, 한 Page 가 길면 시간이 제곱으로 는다
 * (3000줄 아카이브 약 3분, 그동안 서버가 다른 요청에 답하지 못했다). 그래서 대화가 길어지면 PART_CHARS 쯤에서
 * 새 Page 를 시작한다. 그 자리 앞 쪽은 아래가 비지만, 나누는 일은 긴 글에서만 생긴다.
 * canBreak 가 false 인 자리(이어 말하는 덩어리 한가운데)는 피하되, 그래도 너무 길어지면 나눈다.
 */
function splitLong(count: number, weight: (i: number) => number, canBreak: (i: number) => boolean = () => true) {
  const parts: [number, number][] = [];
  let start = 0;
  let sum = 0;
  for (let i = 0; i < count; i++) {
    if (i > start && (sum >= PART_CHARS * 2 || (sum >= PART_CHARS && canBreak(i)))) {
      parts.push([start, i]);
      start = i;
      sum = 0;
    }
    sum += weight(i);
  }
  parts.push([start, count]);
  return parts;
}

/**
 * A4 쪽들. 본문은 줄 간격을 준 View 로 감싸고, 꼬리말은 그 밖에 둔다.
 * react-pdf 는 쪽 번호(render)가 있는 fixed 요소를 쪽마다 다시 배치하면서, 물려받은 unitless lineHeight 에
 * 글자 크기를 거듭 곱한다(1.75 → 13 → 98 → …). 열 쪽쯤 넘으면 값이 1e21 을 넘어
 * "unsupported number" 로 PDF 를 만들지 못했다. 그래서 꼬리말은 lineHeight 를 물려받지 않게 한다.
 */
function Sheet({ footer, children }: { footer: string; children: ReactNode }) {
  return (
    <Page size="A4" style={s.page}>
      <View style={s.content}>{children}</View>
      <Footer text={footer} />
    </Page>
  );
}

/** 쪽마다 아래에 붙는 제목과 쪽 번호 */
function Footer({ text }: { text: string }) {
  return (
    <View style={s.footer} fixed>
      <Text>{text}</Text>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}

/** 로그마다 새 쪽에서 시작하는 PDF 한 파일 */
export function renderLogsPdf(logs: PdfLog[], siteTitle: string) {
  const one = logs[0];
  const title = logs.length > 1 ? `로그 ${logs.length}개` : [one.title ?? "무제", one.pageName].filter(Boolean).join(" · ");
  return renderToBuffer(
    <Document title={title} creator={siteTitle} producer={siteTitle} language="ko">
      {logs.map((log, i) => (
        <LogPages key={i} log={log} siteTitle={siteTitle} />
      ))}
    </Document>,
  );
}

// ---------- 아카이브 ----------

const itemAnchor = (postId: number, index: number) => `board-${postId}-${index}`;

/** 대화 글: https://… 주소와 [글자](주소) 는 눌러서 여는 링크로 (화면과 같게) */
function linked(text: string) {
  return splitLinks(text).map((p, i) =>
    p.url ? (
      <Link key={i} src={p.url} style={s.link}>
        {p.text}
      </Link>
    ) : (
      p.text
    ),
  );
}

/**
 * 대화 한 줄에 붙은 메모들. 번호는 화면의 핀 번호와 같은 읽는 순서다.
 * 메모·메모 댓글 하나하나만 쪽에서 나누지 않는다. 상자를 통째로 묶으면 메모 댓글이 많을 때 한 쪽을 넘어 아래가 잘렸다.
 */
function MemoNotes({ memos, numberOf, center }: { memos: BoardMemo[]; numberOf: (id: number) => number; center?: boolean }) {
  return (
    <View style={[s.notes, center ? { marginHorizontal: 24 } : {}]}>
      {memos.map((m, i) => (
        <View key={m.id} style={i > 0 ? { marginTop: 5 } : {}}>
          <View wrap={false}>
            <Text style={s.noteMeta}>
              메모 {numberOf(m.id)} · {m.authorName ?? "알 수 없음"} · {formatShort(m.createdAt)}
            </Text>
            <Text style={s.note}>{m.body}</Text>
          </View>
          {m.comments.map((c) => (
            <View key={c.id} style={s.memoComment} wrap={false}>
              <Text style={s.noteMeta}>
                {c.authorName ?? "알 수 없음"} · {formatShort(c.createdAt)}
              </Text>
              <Text style={s.note}>{c.body}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** 글 머리의 메모 목록. 줄을 누르면 그 대화 줄로 이동한다. */
function MemoIndex({ post, numberOf }: { post: PdfBoardPost; numberOf: (id: number) => number }) {
  const labels = new Map(post.speakers.map((sp) => [sp.name, sp.label]));
  return (
    <View style={s.index}>
      <Text style={s.indexTitle}>메모 {post.memos.length}</Text>
      {post.memos.map((m) => {
        const it = post.items[m.itemIndex];
        const who = !it ? "" : it.type === "date" ? "날짜" : it.speaker ? (labels.get(it.speaker) ?? it.speaker) : "지문";
        const text = m.body.replace(/\s+/g, " ");
        return (
          <Link key={m.id} src={`#${itemAnchor(post.id, m.itemIndex)}`} style={s.indexRow}>
            <Text style={s.indexTime}>메모 {numberOf(m.id)}</Text>
            <Text style={[s.indexName, { width: 90 }]}>{who}</Text>
            <Text style={s.indexText}>
              {text.length > 34 ? `${text.slice(0, 34)}…` : text}
              {m.comments.length > 0 && `  · 댓글 ${m.comments.length}`}
            </Text>
          </Link>
        );
      })}
    </View>
  );
}

function BoardPages({ post, siteTitle }: { post: PdfBoardPost; siteTitle: string }) {
  const labels = new Map(post.speakers.map((sp) => [sp.name, sp.label]));
  const numbers = new Map(post.memos.map((m, i) => [m.id, i + 1]));
  const numberOf = (id: number) => numbers.get(id) ?? 0;
  const memosAt = Map.groupBy(post.memos, (m) => m.itemIndex);
  const format = CHAT_FORMATS.find((f) => f.value === post.format)?.label;
  const info = [post.category?.name, post.authorName ?? "알 수 없음", format].filter(Boolean).join(" · ");

  const sameSpeaker = (i: number) => {
    const it = post.items[i];
    const prev = post.items[i - 1];
    return it.type === "msg" && !!it.speaker && prev?.type === "msg" && prev.speaker === it.speaker;
  };
  const weight = (i: number) => {
    const it = post.items[i];
    const memos = memosAt.get(i) ?? [];
    return (
      ITEM_CHARS +
      (it.type === "msg" ? it.body.length : 0) +
      memos.reduce((n, m) => n + m.body.length + 40 + m.comments.reduce((c, mc) => c + mc.body.length + 40, 0), 0)
    );
  };
  const parts = splitLong(post.items.length, weight, (i) => !sameSpeaker(i));

  const item = (it: ChatItem, i: number) => {
    const memos = memosAt.get(i);
    if (it.type === "date") {
      return (
        <View key={i} id={itemAnchor(post.id, i)}>
          <View style={s.day} minPresenceAhead={40}>
            <View style={s.dayLine} />
            <Text style={s.dayText}>{it.text}</Text>
            <View style={s.dayLine} />
          </View>
          {memos && <MemoNotes memos={memos} numberOf={numberOf} center />}
        </View>
      );
    }
    if (!it.speaker) {
      return (
        <View key={i} id={itemAnchor(post.id, i)} style={s.post}>
          <Text style={s.narration}>{linked(it.body)}</Text>
          {memos && <MemoNotes memos={memos} numberOf={numberOf} center />}
        </View>
      );
    }
    // 같은 사람이 이어 말하면 한 덩어리로 묶는다: 이름은 처음에만, 구분선은 마지막에만 (화면과 같게)
    const prev = post.items[i - 1];
    const first = !sameSpeaker(i);
    const last = !(i + 1 < post.items.length && sameSpeaker(i + 1));
    // 이어 말한 줄은 시간이 바뀔 때만 시간을 쓴다
    const time = first || (prev?.type === "msg" && prev.time !== it.time) ? it.time : null;
    return (
      <View
        key={i}
        id={itemAnchor(post.id, i)}
        style={[s.post, first ? {} : { paddingTop: 0 }, last ? {} : { paddingBottom: memos ? 8 : 3, borderBottomWidth: 0 }]}
      >
        {first ? (
          <View style={s.head} minPresenceAhead={28}>
            <Text style={s.name}>{labels.get(it.speaker) ?? it.speaker}</Text>
            {time && <Text style={s.meta}>{time}</Text>}
          </View>
        ) : (
          time && <Text style={[s.meta, { marginLeft: 0 }]}>{time}</Text>
        )}
        <Text style={first ? s.body : {}}>{linked(it.body)}</Text>
        {memos && <MemoNotes memos={memos} numberOf={numberOf} />}
      </View>
    );
  };

  return parts.map(([start, end], part) => (
    <Sheet key={start} footer={`${dayKey(post.createdAt)} ${post.title}`}>
      {part === 0 && (
        <>
          <Text style={s.label}>{siteTitle.toUpperCase()} · ARCHIVE</Text>
          <Text style={s.date}>{dayKey(post.createdAt)}</Text>
          <Text style={s.title}>{post.title}</Text>
          <Text style={s.cast}>{info}</Text>
          {post.tags.length > 0 && <Text style={[s.cast, { marginTop: 2 }]}>{post.tags.map((t) => `#${t.name}`).join(" ")}</Text>}
          {post.links.length > 0 && (
            <View style={s.postLinks}>
              {post.links.map((l, i) => (
                <Text key={i}>
                  <Link src={l.url} style={s.link}>
                    {linkText(l)}
                  </Link>
                  {l.label && <Text style={{ color: MUTED }}>  {l.url}</Text>}
                </Text>
              ))}
            </View>
          )}
          <View style={s.rule} />
          {post.memos.length > 0 && <MemoIndex post={post} numberOf={numberOf} />}

          {post.items.length === 0 && <Text style={s.empty}>대화가 없습니다.</Text>}
        </>
      )}
      {post.items.slice(start, end).map((it, j) => item(it, start + j))}

      {part === parts.length - 1 && post.comments.length > 0 && (
        <View>
          <Text style={s.section} minPresenceAhead={40}>
            댓글 {post.comments.length}
          </Text>
          {post.comments.map((c) => (
            <View key={c.id} style={s.comment} wrap={false}>
              <View style={s.head}>
                <Text style={s.name}>{c.authorName ?? "알 수 없음"}</Text>
                <Text style={s.meta}>{formatShort(c.createdAt)}</Text>
              </View>
              <Text style={s.body}>{c.body}</Text>
            </View>
          ))}
        </View>
      )}
    </Sheet>
  ));
}

/** 아카이브 글마다 새 쪽에서 시작하는 PDF 한 파일 */
export function renderBoardsPdf(posts: PdfBoardPost[], siteTitle: string) {
  const title = posts.length === 1 ? posts[0].title : `아카이브 ${posts.length}개`;
  return renderToBuffer(
    <Document title={title} creator={siteTitle} producer={siteTitle} language="ko">
      {posts.map((post) => (
        <BoardPages key={post.id} post={post} siteTitle={siteTitle} />
      ))}
    </Document>,
  );
}
