import "server-only";
import type { TransactionSql } from "postgres";
import { sql } from "./db";
import { getPost } from "./data";
import { HttpError } from "./http";
import { lockLog } from "./log-lock";
import { CHANNEL, notifyMeta } from "./realtime";
import { resolveScript } from "./scripts";
import { POST_MAX_LENGTH, type BoardLink, type DiceResult, type PostKind } from "./types";

async function notify(tx: TransactionSql, logId: number, rev: number) {
  await tx`select pg_notify(${CHANNEL}, ${JSON.stringify({ logId, rev })})`;
}

/** allowEmpty: 주사위가 함께 있으면 본문 없이도 보낼 수 있다. */
export function validateBody(raw: unknown, { allowEmpty = false } = {}) {
  if ((raw === undefined || raw === null) && allowEmpty) return "";
  if (typeof raw !== "string") throw new HttpError(400, "내용이 없습니다.");
  // 앞쪽 들여쓰기는 살리고 끝의 공백/줄바꿈만 정리한다.
  const body = raw.replace(/\r\n?/g, "\n").replace(/\s+$/, "");
  if (body.trim().length === 0 && !allowEmpty) throw new HttpError(400, "내용이 없습니다.");
  if (body.length > POST_MAX_LENGTH) throw new HttpError(400, `${POST_MAX_LENGTH}자까지 쓸 수 있습니다.`);
  return body;
}

export async function createPost(
  userId: number,
  logId: number,
  input: {
    kind: PostKind;
    characterId: number | null;
    body: string;
    dice: DiceResult | null;
    standingImageId?: number | null;
    avatarImageId?: number | null;
    /** 채팅 페이지. null 이면 기본 페이지(메인) */
    pageId?: number | null;
    links?: BoardLink[];
  },
) {
  let revealed = false;
  const id = await sql.begin(async (tx) => {
    await lockLog(tx, logId);
    const [log] = await tx`select id from logs where id = ${logId}`;
    if (!log) throw new HttpError(404, "로그를 찾을 수 없습니다.");
    if (input.pageId) {
      const [page] = await tx<{ owner_id: number | null }[]>`
        select owner_id from log_pages where id = ${input.pageId} and log_id = ${logId}`;
      if (!page) throw new HttpError(400, "페이지를 찾을 수 없습니다. 새로고침해 주세요.");
      // 개인 대화창에는 그 주인만 쓴다.
      if (page.owner_id !== null && page.owner_id !== userId) throw new HttpError(403, "다른 사람의 개인 대화창에는 쓸 수 없습니다.");
    }

    if (input.kind === "character") {
      // 이 로그에 등록된 캐릭터이면서, 내가 소유한 캐릭터여야 한다.
      const [ok] = await tx`
        select 1 from log_characters lc join characters c on c.id = lc.character_id
        where lc.log_id = ${logId} and c.id = ${input.characterId} and c.owner_id = ${userId}
          and c.deleted_at is null`;
      if (!ok) throw new HttpError(403, "이 캐릭터로는 글을 쓸 수 없습니다.");

      // 고른 표정 이미지는 그 캐릭터의 것이어야 하고 종류도 맞아야 한다.
      for (const [id, kind] of [
        [input.standingImageId, "standing"],
        [input.avatarImageId, "profile"],
      ] as const) {
        if (!id) continue;
        const [img] = await tx`
          select 1 from character_images where id = ${id} and character_id = ${input.characterId} and kind = ${kind}`;
        if (!img) throw new HttpError(400, "고른 이미지를 찾을 수 없습니다. 새로고침해 주세요.");
      }
    }

    // "[@키워드]" 가 들어 있으면 스크립트 대답을 글에 붙인다 (차례 넘기기·숨은 핸드아웃 공개도 이 트랜잭션 안에서)
    const script = await resolveScript(tx, logId, userId, input.body);
    revealed = !!script?.revealed.length;

    const [row] = await tx<{ id: number; rev: number }[]>`
      insert into posts (log_id, page_id, author_id, kind, character_id, body, dice, script, standing_image_id, avatar_image_id, links)
      values (${logId}, ${input.pageId ?? null}, ${userId}, ${input.kind}, ${input.kind === "character" ? input.characterId : null}, ${input.body},
              ${input.dice ? sql.json(input.dice) : null}, ${script ? sql.json(script) : null},
              ${input.kind === "character" ? (input.standingImageId ?? null) : null},
              ${input.kind === "character" ? (input.avatarImageId ?? null) : null},
              ${sql.json(input.links ?? [])})
      returning id, rev`;
    await tx`update logs set updated_at = now() where id = ${logId}`;
    await notify(tx, logId, row.rev);
    return row.id;
  });
  // 공개된 핸드아웃은 보고 있는 모두에게 팝업으로 뜬다
  if (revealed) await notifyMeta(logId, "handouts");
  return (await getPost(id))!;
}

/**
 * 본문과 표정(스탠딩·프로필 이미지)을 고칠 수 있다. look 을 주지 않으면 표정은 그대로 둔다.
 * 주사위 결과는 바꿀 수 없고, 주사위가 있는 글만 본문을 비울 수 있다.
 */
export async function editPost(
  userId: number,
  logId: number,
  postId: number,
  body: string,
  look?: { standingImageId: number | null; avatarImageId: number | null },
  /** 보냈을 때만 바꾼다 */
  links?: BoardLink[],
) {
  await sql.begin(async (tx) => {
    await lockLog(tx, logId);
    const [post] = await tx<{ character_id: number | null }[]>`
      select character_id from posts
      where id = ${postId} and log_id = ${logId} and author_id = ${userId} and deleted_at is null
        and script is null`;
    // 스크립트 대답이 붙은 글은 고치면 대답과 어긋나므로 고칠 수 없다 (지우기만 된다)
    if (!post) throw new HttpError(404, "수정할 수 있는 글이 아닙니다.");
    // 지문에는 표정이 없다.
    const setLook = look !== undefined && post.character_id !== null;
    if (setLook) {
      // 고른 표정 이미지는 그 캐릭터의 것이어야 하고 종류도 맞아야 한다.
      for (const [id, kind] of [
        [look.standingImageId, "standing"],
        [look.avatarImageId, "profile"],
      ] as const) {
        if (!id) continue;
        const [img] = await tx`
          select 1 from character_images where id = ${id} and character_id = ${post.character_id} and kind = ${kind}`;
        if (!img) throw new HttpError(400, "고른 이미지를 찾을 수 없습니다. 새로고침해 주세요.");
      }
    }
    const [row] = await tx<{ rev: number }[]>`
      update posts set body = ${body}, edited_at = now(), rev = nextval('post_rev_seq')
        ${setLook ? tx`, standing_image_id = ${look.standingImageId}, avatar_image_id = ${look.avatarImageId}` : tx``}
        ${links ? tx`, links = ${tx.json(links)}` : tx``}
      where id = ${postId}
        and (${body} <> '' or dice is not null or ${links ? tx`${links.length > 0}` : tx`links <> '[]'`})
      returning rev`;
    if (!row) throw new HttpError(404, "수정할 수 있는 글이 아닙니다.");
    await notify(tx, logId, row.rev);
  });
  return (await getPost(postId))!;
}

export async function deletePost(userId: number, logId: number, postId: number) {
  await sql.begin(async (tx) => {
    await lockLog(tx, logId);
    const [row] = await tx<{ rev: number }[]>`
      update posts set body = '', deleted_at = now(), rev = nextval('post_rev_seq')
      where id = ${postId} and log_id = ${logId} and author_id = ${userId} and deleted_at is null
      returning rev`;
    if (!row) throw new HttpError(404, "삭제할 수 있는 글이 아닙니다.");
    await tx`delete from bookmarks where post_id = ${postId}`;
    await notify(tx, logId, row.rev);
  });
}
