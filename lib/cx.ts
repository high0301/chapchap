/** 조건부 className 합치기. falsy 값은 버린다. */
export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}
