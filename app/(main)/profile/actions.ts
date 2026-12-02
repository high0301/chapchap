"use server";

import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { checkSpace } from "@/lib/spaces";

/**
 * 프로필 화면의 좌/우 캐릭터를 저장한다. 모두가 같이 보는 조합이다.
 * 바뀐 쪽만 넘겨서, 다른 사람이 그사이 바꾼 반대쪽을 옛 값으로 덮어쓰지 않는다.
 * 없는/삭제된 캐릭터는 빈 슬롯으로 저장.
 */
export async function saveProfileSides(rawSpaceId: number, changes: { l?: number | null; r?: number | null }) {
  await requireUser();
  // 배포용: 프로필 게시판마다 따로 기억한다
  const spaceId = await checkSpace("profile", rawSpaceId);
  if (spaceId === null) return;
  const valid = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
  const hasL = changes.l !== undefined;
  const hasR = changes.r !== undefined;
  if (!hasL && !hasR) return;
  const l = valid(changes.l);
  const r = valid(changes.r);
  const pickedL = sql`(select id from characters where id = ${l} and deleted_at is null)`;
  const pickedR = sql`(select id from characters where id = ${r} and deleted_at is null)`;
  await sql`
    insert into profile_space_stage (space_id, left_id, right_id, saved_at)
    values (${spaceId}, ${pickedL}, ${pickedR}, now())
    on conflict (space_id) do update set
      left_id = case when ${hasL} then excluded.left_id else profile_space_stage.left_id end,
      right_id = case when ${hasR} then excluded.right_id else profile_space_stage.right_id end,
      saved_at = now()`;
}

/** 프로필 화면에서 끌어 옮긴 전신 이미지 위치를 저장한다. 내 캐릭터만. updated_at 은 두어 이미지 캐시를 깨지 않는다. */
export async function savePortraitOffset(id: number, x: number, y: number) {
  const user = await requireUser();
  const clamp = (v: number) => (Number.isFinite(v) ? Math.max(-100, Math.min(100, v)) : 0);
  await sql`
    update characters set portrait_x = ${clamp(x)}, portrait_y = ${clamp(y)}
    where id = ${id} and owner_id = ${user.id} and deleted_at is null`;
}
