"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isSendKeyValue, type SendKeyDevice } from "@/lib/send-key";

export async function setSendKey(device: SendKeyDevice, key: string): Promise<{ error?: string; ok?: number }> {
  const user = await requireUser();
  if (!isSendKeyValue(key)) return { error: "고를 수 없는 전송 키입니다." };
  if (device === "pc") await sql`update users set send_key_pc = ${key} where id = ${user.id}`;
  else if (device === "mobile") await sql`update users set send_key_mobile = ${key} where id = ${user.id}`;
  else return { error: "알 수 없는 기기입니다." };
  refresh();
  return { ok: Date.now() };
}
