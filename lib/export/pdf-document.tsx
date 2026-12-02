import "server-only";
import path from "node:path";
import { Document, Font, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { LogDetail } from "../data";
import { dayKey, formatLogDate, formatShort, formatTime } from "../time";
import type { Bookmark, Post } from "../types";
import { formatDice } from "./shared";

export type PdfLog = LogDetail & { posts: Post[] };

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
    lineHeight: 1.75,
  },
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

/** 책갈피에 달린 메모들. 메모 없이 꽂기만 했으면 꽂은 사람만 남긴다. */
function BookmarkNotes({ bookmark, center }: { bookmark: Bookmark; center?: boolean }) {
  return (
    <View style={[s.notes, center ? { marginHorizontal: 24 } : {}]} wrap={false}>
      {bookmark.notes.length === 0 ? (
        <Text style={s.noteMeta}>
          책갈피 · {bookmark.createdByName ?? "알 수 없음"} · {formatShort(bookmark.createdAt)}
        </Text>
      ) : (
        bookmark.notes.map((n, i) => (
          <View key={n.id} style={i > 0 ? { marginTop: 4 } : {}}>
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
  const dice = post.dice && <Text style={[s.dice, post.kind === "narration" ? { textAlign: "center" } : {}]}>{formatDice(post.dice)}</Text>;
  const bookmark = post.bookmark;

  if (post.kind === "narration") {
    return (
      <View id={postAnchor(post.id)} style={s.post}>
        {post.body !== "" && <Text style={s.narration}>{post.body}</Text>}
        {dice}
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
      {bookmark && <BookmarkNotes bookmark={bookmark} />}
    </View>
  );
}

/** 로그 머리의 책갈피 목록. 줄을 누르면 그 글로 이동한다. */
function BookmarkIndex({ posts }: { posts: Post[] }) {
  return (
    <View style={s.index}>
      <Text style={s.indexTitle}>책갈피 {posts.length}</Text>
      {posts.map((p) => {
        const text = [p.body, p.dice && formatDice(p.dice)].filter(Boolean).join(" ").replace(/\s+/g, " ");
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

function LogPages({ log, siteTitle }: { log: PdfLog; siteTitle: string }) {
  const title = log.title ?? "무제";
  const marked = log.posts.filter((p) => p.bookmark);
  return (
    <Page size="A4" style={s.page}>
      <Text style={s.label}>{siteTitle.toUpperCase()} · LOG</Text>
      <Text style={s.date}>{formatLogDate(log.logDate)}</Text>
      <Text style={s.title}>{title}</Text>
      {log.characters.length > 0 && <Text style={s.cast}>등장 · {log.characters.map((c) => c.name).join(", ")}</Text>}
      <View style={s.rule} />
      {marked.length > 0 && <BookmarkIndex posts={marked} />}

      {log.posts.length === 0 && <Text style={s.empty}>남겨진 글이 없습니다.</Text>}
      {log.posts.map((p, i) => (
        <View key={p.id}>
          {(i === 0 || dayKey(log.posts[i - 1].createdAt) !== dayKey(p.createdAt)) && (
            <View style={s.day} minPresenceAhead={40}>
              <View style={s.dayLine} />
              <Text style={s.dayText}>{dayKey(p.createdAt)}</Text>
              <View style={s.dayLine} />
            </View>
          )}
          <PostView post={p} />
        </View>
      ))}

      <View style={s.footer} fixed>
        <Text>
          {formatLogDate(log.logDate)} {title}
        </Text>
        <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </View>
    </Page>
  );
}

/** 로그마다 새 쪽에서 시작하는 PDF 한 파일 */
export function renderLogsPdf(logs: PdfLog[], siteTitle: string) {
  const title = logs.length === 1 ? (logs[0].title ?? "무제") : `로그 ${logs.length}개`;
  return renderToBuffer(
    <Document title={title} creator={siteTitle} producer={siteTitle} language="ko">
      {logs.map((log) => (
        <LogPages key={log.id} log={log} siteTitle={siteTitle} />
      ))}
    </Document>,
  );
}
