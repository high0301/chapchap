import {
  WORLD_FIELD_TITLE_MAX,
  WORLD_FIELD_TYPES,
  WORLD_FIELDS_MAX,
  WORLD_IMAGES_PER_FIELD,
  WORLD_LIST_ITEM_MAX,
  WORLD_LIST_MAX,
  WORLD_LONGTEXT_MAX,
  WORLD_TEXT_MAX,
  WORLD_URL_MAX,
  type WorldField,
  type WorldFieldShape,
  type WorldFieldType,
  type WorldSpan,
} from "./types";

// WORLD 필드 목록을 읽고 다듬는다. 서버(저장)와 화면(템플릿 적용)이 같이 쓴다.

const isType = (v: unknown): v is WorldFieldType => WORLD_FIELD_TYPES.some((t) => t.type === v);
const spanOf = (v: unknown): WorldSpan => (v === 1 || v === 2 || v === 3 || v === 4 ? v : 1);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const oneLine = (v: unknown) => str(v).replace(/\s+/g, " ").trim();

/** http(s) 주소만 받는다. 아니면 null */
export function safeUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** 템플릿용 구성: 종류·제목·너비·높이만 */
export function readShapes(input: unknown): WorldFieldShape[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((f) => f && typeof f === "object" && isType((f as Record<string, unknown>).type))
    .slice(0, WORLD_FIELDS_MAX)
    .map((f: Record<string, unknown>) => ({
      type: f.type as WorldFieldType,
      title: oneLine(f.title).slice(0, WORLD_FIELD_TITLE_MAX),
      span: spanOf(f.span),
      rows: spanOf(f.rows),
    }));
}

/**
 * 저장할 필드 목록. 형식이 틀리면 오류 문구를 돌려준다.
 * 이미지 id 는 숫자인지만 본다(이 글에 붙일 수 있는지는 저장할 때 확인).
 */
export function readFields(input: unknown): { fields: WorldField[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "잘못된 요청입니다." };
  if (input.length > WORLD_FIELDS_MAX) return { error: `필드는 ${WORLD_FIELDS_MAX}개까지 넣을 수 있습니다.` };
  const ids = new Set<string>();
  const fields: WorldField[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return { error: "잘못된 요청입니다." };
    const f = raw as Record<string, unknown>;
    const id = str(f.id);
    if (!/^[\w-]{1,40}$/.test(id) || ids.has(id) || !isType(f.type)) return { error: "잘못된 요청입니다." };
    ids.add(id);
    const title = oneLine(f.title);
    if (title.length > WORLD_FIELD_TITLE_MAX) return { error: `필드 제목은 ${WORLD_FIELD_TITLE_MAX}자까지 쓸 수 있습니다.` };
    const base = { id, title, span: spanOf(f.span), rows: spanOf(f.rows) };
    const name = title || "제목 없는 필드";

    switch (f.type) {
      case "heading":
        if (!title) return { error: "소제목을 적어 주세요." };
        fields.push({ ...base, type: "heading" });
        break;
      case "text":
      case "longtext": {
        const text = f.type === "text" ? oneLine(f.text) : str(f.text).replace(/\r\n?/g, "\n").trim();
        const max = f.type === "text" ? WORLD_TEXT_MAX : WORLD_LONGTEXT_MAX;
        if (text.length > max) return { error: `"${name}" 은(는) ${max.toLocaleString()}자까지 쓸 수 있습니다.` };
        fields.push({ ...base, type: f.type, text });
        break;
      }
      case "list": {
        const items = (Array.isArray(f.items) ? f.items : []).map(oneLine).filter(Boolean);
        if (items.length > WORLD_LIST_MAX) return { error: `"${name}" 목록은 ${WORLD_LIST_MAX}개까지 넣을 수 있습니다.` };
        if (items.some((i) => i.length > WORLD_LIST_ITEM_MAX))
          return { error: `"${name}" 목록 항목은 ${WORLD_LIST_ITEM_MAX}자까지 쓸 수 있습니다.` };
        fields.push({ ...base, type: "list", items });
        break;
      }
      case "link": {
        const rawUrl = str(f.url).trim();
        const label = oneLine(f.label).slice(0, WORLD_FIELD_TITLE_MAX);
        if (rawUrl.length > WORLD_URL_MAX) return { error: `"${name}" 주소가 너무 깁니다.` };
        const url = rawUrl ? safeUrl(rawUrl) : "";
        if (url === null) return { error: `"${name}" 에는 http:// 나 https:// 로 시작하는 주소를 넣어 주세요.` };
        fields.push({ ...base, type: "link", url, label });
        break;
      }
      case "image": {
        const images = [...new Set((Array.isArray(f.images) ? f.images : []).filter((v): v is number => Number.isInteger(v) && (v as number) > 0))];
        if (images.length > WORLD_IMAGES_PER_FIELD)
          return { error: `"${name}" 에는 이미지를 ${WORLD_IMAGES_PER_FIELD}장까지 넣을 수 있습니다.` };
        fields.push({ ...base, type: "image", images });
        break;
      }
    }
  }
  return { fields };
}

/** 검색용 글: 필드 제목과 값을 줄바꿈으로 잇는다 */
export function searchTextOf(title: string, fields: WorldField[]) {
  const parts = [title];
  for (const f of fields) {
    parts.push(f.title);
    if (f.type === "text" || f.type === "longtext") parts.push(f.text);
    else if (f.type === "list") parts.push(...f.items);
    else if (f.type === "link") parts.push(f.label, f.url);
  }
  return parts.filter(Boolean).join("\n");
}
