import "server-only";
import { sql } from "./db";
import { DEFAULT_SEND_KEYS, isSendKeyValue, type SendKeys } from "./send-key";

export async function getSendKeys(userId: number): Promise<SendKeys> {
  const [row] = await sql<{ send_key_pc: string; send_key_mobile: string }[]>`
    select send_key_pc, send_key_mobile from users where id = ${userId}`;
  if (!row) return DEFAULT_SEND_KEYS;
  return {
    pc: isSendKeyValue(row.send_key_pc) ? row.send_key_pc : DEFAULT_SEND_KEYS.pc,
    mobile: isSendKeyValue(row.send_key_mobile) ? row.send_key_mobile : DEFAULT_SEND_KEYS.mobile,
  };
}
