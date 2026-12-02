import { notFound } from "next/navigation";

/** URL 의 숫자 id. 형식이 틀리면 404. */
export function parseIdParam(value: string) {
  if (!/^\d{1,9}$/.test(value)) notFound();
  return Number(value);
}
