/*
  게시판별 목록 타입 (Settings → List Type). 서버와 화면이 같이 쓴다.
  배포용: 종류가 아니라 게시판(spaces.list_type)마다 고른다.
  basic: 게시판마다 원래 쓰던 목록 / thumb: 섬네일 가로타입 (왼쪽 섬네일, 오른쪽 글) /
  thumb-v: 섬네일 세로타입 (위 섬네일, 아래 글). 두 섬네일 타입을 묶어 섬네일 리스트라 부르고, 글마다 섬네일이 꼭 있어야 한다
*/
import type { SecretKind } from "./secret-shared";

/** 섬네일을 다는 글 종류 */
export type ListKind = Exclude<SecretKind, "gallery">;
export type ListType = "basic" | "thumb" | "thumb-v";

/** 목록 타입을 고를 수 있는 게시판 종류 (spaces.kind) */
export const LIST_SPACE_KINDS = ["log", "board", "world", "documents"] as const;

export const LIST_TYPES: { value: ListType; label: string }[] = [
  { value: "basic", label: "기본" },
  { value: "thumb", label: "섬네일 가로타입" },
  { value: "thumb-v", label: "섬네일 세로타입" },
];

export const isListType = (v: unknown): v is ListType => LIST_TYPES.some((t) => t.value === v);

/** 글쓰기/수정 폼의 섬네일 칸 이름 */
export const THUMB_FIELD = "thumb";
export const THUMB_MAX_MB = 10;

export const thumbUrl = (id: number) => `/api/thumbs/${id}`;
