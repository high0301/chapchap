// 서버와 클라이언트가 공유하는 직렬화 가능한 타입
import type { ChatFormat, ChatSpeaker } from "./chat-parse";

export type CharacterRef = {
  id: number;
  name: string;
  avatarUrl: string | null;
};

/** 캐릭터의 추가 이미지. standing = 로그 옆 전신, profile = 대화 옆 프로필 사진 */
export type CharacterImageKind = "standing" | "profile";
export type CharacterImage = {
  id: number;
  kind: CharacterImageKind;
  keyword: string;
  /** 배포용: 스탠딩이 모바일에서 좌우로 잘릴 때 보이게 둘 가로 위치 (이미지 너비의 %, 50 = 가운데) */
  cropX: number;
};
export const CHARACTER_IMAGE_KEYWORD_MAX = 20;
export const CHARACTER_IMAGES_MAX = 40;

export function characterImageUrl(id: number) {
  return `/api/characters/images/${id}`;
}

/** 작성 칸에서 고를 수 있는 내 캐릭터 (+ 표정 이미지 키워드) */
export type ComposerCharacter = CharacterRef & { images: CharacterImage[] };

/** 로그 화면에서 스탠딩이 서는 쪽 */
export type StandingSide = "left" | "right";

export type CharacterWithOwner = CharacterRef & {
  ownerId: number;
  ownerName: string;
};

export type CharacterProfile = CharacterWithOwner & {
  /** 로그 대화에 보일 이름. null 이면 name(풀네임) */
  shortName: string | null;
  age: string | null;
  gender: string | null;
  height: string | null;
  appearance: string | null;
  description: string | null;
  portraitUrl: string | null;
  /** 프로필 화면에서 옮긴 전신 이미지 위치 (이미지 너비/높이에 대한 %) */
  portraitX: number;
  portraitY: number;
};

export const PROFILE_LIMITS = { name: 40, shortName: 40, age: 40, gender: 40, height: 40, appearance: 2000, description: 10000 } as const;

export type PostKind = "character" | "narration";

// TRPG 표준 다면체 주사위 세트 (d100 = 퍼센타일)
export const DICE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
export type DieSides = (typeof DICE_SIDES)[number];
/** 한 글에 굴릴 수 있는 주사위 개수 상한 */
export const DICE_MAX_COUNT = 20;

export type DiceResult = {
  notation: string;
  groups: { sides: DieSides; rolls: number[] }[];
  total: number;
};

/** "[@키워드]" 하나에 대한 대답 */
export type ScriptReply = {
  /** 부른 키워드 (쓴 그대로). 없는 키워드에 기본 대답이면 fallback true */
  keyword: string;
  fallback: boolean;
  text: string;
  /** "모두 답하면 다음으로" 키워드에서 아직 다 답하지 않았을 때: 이번 차례에 답한 사람 수 / 참가자 수 (text 는 기다린다는 안내) */
  waiting?: { done: number; total: number };
};

/** "[@키워드]" 가 들어간 글에 붙는 스크립트 대답 (lib/scripts.ts). 글 속에 부른 차례대로. */
export type PostScript = {
  name: string;
  replies: ScriptReply[];
  /** 이 글로 공개된 핸드아웃 제목 */
  revealed: string[];
};

export type Post = {
  id: number;
  logId: number;
  kind: PostKind;
  body: string;
  rev: number;
  authorId: number;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  character: CharacterRef | null;
  dice: DiceResult | null;
  script: PostScript | null;
  bookmark: Bookmark | null;
  /** 이 글에서 고른 스탠딩 이미지 id (없으면 null). 프로필 이미지는 character.avatarUrl 에 이미 반영돼 있다. */
  standingImageId: number | null;
  /** 이 글에서 고른 프로필 이미지 id (없으면 null). 수정할 때 지금 고른 표정을 보여 주는 데 쓴다. */
  avatarImageId: number | null;
  /** 배포용: 고른 스탠딩의 모바일 자르기 가로 위치 (CharacterImage.cropX). 스탠딩이 없으면 null */
  standingCropX: number | null;
  /** 글이 놓인 채팅 페이지. null 이면 기본 페이지(메인) */
  pageId: number | null;
  /** 말풍선 아래에 붙는 링크 */
  links: BoardLink[];
};

/** 로그 안의 채팅 페이지(탭). 기본 페이지(메인)는 이 목록에 없고 id 가 null 이다. */
export type LogPage = {
  id: number;
  name: string;
  /** 개인 방식 로그에서 그 참가자의 개인 페이지면 주인 id. 일반 페이지는 null */
  ownerId: number | null;
};

/**
 * unified(기본): 한 화면에서 탭으로 페이지 전환
 * personal(통합·개인): 참가자별 개인 대화창 좌우(주인만 씀) + 통합 대화 플로팅 창
 */
export type LogMode = "unified" | "personal";
export const SHARED_PAGE_NAME = "통합";
export const MAIN_PAGE_NAME = "메인";
export const LOG_PAGE_NAME_MAX = 30;
export const LOG_PAGES_MAX = 20;

/** 로그에 올려 두고 레이어 팝업으로 열람하는 자료 */
export type Handout = {
  id: number;
  title: string;
  body: string;
  /** v: 그림이 바뀔 때마다 달라지는 값 (캐시 무효화) */
  image: { width: number; height: number; v: number } | null;
  links: BoardLink[];
  createdBy: number | null;
  createdByName: string | null;
  updatedAt: string;
  /** false 면 올린 사람에게만 보인다 (다른 사람 목록에는 아예 오지 않는다) */
  published: boolean;
  /** 공개된 남의 핸드아웃을 아직 열어 보지 않았다 (방문자는 늘 false) */
  unread: boolean;
  /** 내가 올린 것 (숨기기는 올린 사람만) */
  mine: boolean;
  /** 스크립트 사용법: 늘 공개, 숨기기·수정·삭제 없음 (스크립트를 바꾸거나 지울 때만 바뀐다) */
  fixed: boolean;
};
export const HANDOUT_TITLE_MAX = 60;
export const HANDOUT_BODY_MAX = 5000;
export const HANDOUTS_MAX = 50;

export function handoutImageUrl(logId: number, handoutId: number, v: number, thumb = false) {
  return `/api/logs/${logId}/handouts/${handoutId}/image?v=${v}${thumb ? "&thumb=1" : ""}`;
}

export type BookmarkNote = {
  id: number;
  authorId: number | null;
  authorName: string | null;
  body: string;
  createdAt: string;
  reactions: Reaction[];
};

export type Bookmark = {
  createdBy: number | null;
  createdByName: string | null;
  createdAt: string;
  notes: BookmarkNote[];
};

export const BOOKMARK_NOTE_MAX_LENGTH = 1000;

export type LogSummary = {
  id: number;
  title: string | null;
  logDate: string;
  postCount: number;
  lastPostAt: string | null;
};

export const POST_MAX_LENGTH = 20000;

// 아바타는 이 픽셀 크기로만 서버에서 줄여 준다 (1x/2x/3x 표시용).
// 클라이언트가 임의 크기를 요청해 서버 CPU 를 쓰지 못하게 목록으로 고정한다.
export const AVATAR_SIZES = [48, 96, 144, 192, 256] as const;

// 전신 이미지는 너비 기준으로 이 크기들만 만든다 (srcset 용).
export const PORTRAIT_WIDTHS = [480, 800, 1200] as const;

// 배포용: 모바일 로그에서 스탠딩 한쪽이 차지하는 칸의 너비/높이 비율 (보통 휴대폰 기준, 등록 화면의 미리보기에 쓴다).
// 이미지가 이보다 넓으면 높이를 지킨 채 좌우가 잘리고, 잘린 끝은 STANDING_EDGE_FADE 로 흐려진다.
export const STANDING_MOBILE_ASPECT = 0.48;
export const STANDING_EDGE_FADE = "linear-gradient(to right, transparent, #000 18%, #000 82%, transparent)";

// ---------- 갤러리 ----------

// 갤러리 이미지는 너비 기준으로 이 크기들만 만든다 (섬네일 / 목록 / 크게 보기).
export const GALLERY_WIDTHS = [160, 480, 1600] as const;
export const GALLERY_CAPTION_MAX = 200;

/** 이미지 한 장(gallery_photos)의 주소 */
export function galleryImageUrl(photoId: number, width?: (typeof GALLERY_WIDTHS)[number]) {
  return width ? `/api/gallery/${photoId}?w=${width}` : `/api/gallery/${photoId}`;
}

/** 갤러리 이미지 한 장의 업로드 용량 제한 (클라이언트 드롭 검사와 서버가 같이 쓴다) */
export const GALLERY_MAX_MB = 10;

/** 게시물 하나에 담을 수 있는 이미지 수 */
export const GALLERY_PHOTOS_MAX = 20;

export const GALLERY_TAG_MAX = 20;

/** 태그 이름 정리: 공백을 한 칸으로, 앞의 # 은 뗀다. 서버와 입력칸이 같은 규칙을 쓴다. */
export function normalizeTag(raw: string) {
  return raw.replace(/\s+/g, " ").trim().replace(/^#+\s*/, "");
}

export type GalleryLogRef = { id: number; title: string | null; logDate: string; secret?: boolean };

/** 로그에 이어진 문서·아카이브 글 (로그 화면의 "이어진 글" 목록) */
export type LogLinkedItem = { kind: "document" | "board"; id: number; title: string; secret: boolean; createdAt: string };

export type GalleryTag = { id: number; name: string };

/** 로그 카테고리. 로그마다 하나만 고른다. */
export type LogCategory = { id: number; name: string };

export const LOG_CATEGORY_MAX = 20;

/** 로그 목록 카드: 요약 + 카테고리 */
export type LogCard = LogSummary & {
  category: LogCategory | null;
  /** 비밀글 */
  secret: boolean;
  /** 보는 사람이 읽을 수 없는 비밀글 (목록에서 제목을 가렸다) */
  locked?: boolean;
  /** 올려 둔 스크립트. 없으면 null */
  script: LogScriptRef | null;
  /** 로그를 만든 사람 */
  authorName: string | null;
  /** 책갈피에 단 노트 수 (지운 글의 것은 빼고) */
  noteCount: number;
  /** 섬네일 리스트에서 쓰는 섬네일 (없으면 null) */
  thumbId: number | null;
};

/** 로그에 올려 둔 스크립트 (lib/scripts.ts) 의 이름과 키워드 항목 수. 목록·상세에 표시한다. */
export type LogScriptRef = { name: string; entries: number };

export type GalleryPhoto = { id: number; width: number; height: number };

/** 갤러리 게시물의 보기용 정보 (로그 화면 제목 옆 섬네일도 이것). photos 는 한 장 이상, 첫 장이 대표. */
export type GalleryThumb = { id: number; caption: string | null; blur: boolean; photos: GalleryPhoto[]; secret: boolean };

export type GalleryItem = GalleryThumb & {
  uploaderId: number | null;
  uploaderName: string | null;
  createdAt: string;
  logs: GalleryLogRef[];
  tags: GalleryTag[];
  reactions: Reaction[];
  hasPassword: boolean;
  /** 보는 사람이 읽을 수 없는 비밀글 (이미지·설명 등을 비웠다) */
  locked?: boolean;
};

// ---------- 문서 ----------

export const DOCUMENT_MAX_BYTES = 100 * 1024 * 1024;
export const DOCUMENT_TITLE_MAX = 100;

export function documentFileUrl(id: number) {
  return `/api/documents/${id}`;
}

export type DocumentKind = "pdf" | "txt" | "html";

export type DocumentItem = {
  id: number;
  /** 이 문서가 속한 게시판 */
  spaceId: number;
  title: string;
  kind: DocumentKind;
  size: number;
  uploaderId: number | null;
  uploaderName: string | null;
  createdAt: string;
  /** 비밀글 */
  secret: boolean;
  /** 섬네일 리스트에서 쓰는 섬네일 (없으면 null) */
  thumbId: number | null;
  /** 메모에 단 댓글 수 */
  commentCount: number;
  memoCount: number;
  /** 비밀글에 열람 비밀번호가 걸려 있는지 */
  hasPassword: boolean;
  /** 보는 사람이 읽을 수 없는 비밀글 (목록에서 제목을 가렸다) */
  locked?: boolean;
};

export const DOCUMENT_MEMO_MAX_LENGTH = 1000;

/** PDF 쪽 책갈피 */
export type DocumentBookmark = {
  page: number;
  createdById: number | null;
  createdByName: string | null;
  createdAt: string;
};

/** 댓글·메모에 다는 이모지 반응 (아카이브·문서·로그 공용). 앞의 넷은 좋은 쪽, 그다음 슬픔과 불꽃. */
export const REACTIONS = [
  { key: "like", emoji: "👍", label: "좋아요" },
  { key: "heart", emoji: "❤️", label: "사랑해요" },
  { key: "laugh", emoji: "😂", label: "웃겨요" },
  { key: "clap", emoji: "👏", label: "멋져요" },
  { key: "sad", emoji: "😢", label: "슬퍼요" },
  { key: "fire", emoji: "🔥", label: "불타요" },
] as const;
export type BuiltinReactionKey = (typeof REACTIONS)[number]["key"];
/** 기본 반응 키, 또는 커스텀 이모지 "c:<id>" */
export type ReactionKey = BuiltinReactionKey | `c:${number}`;
export const isReactionKey = (v: unknown): v is ReactionKey =>
  REACTIONS.some((r) => r.key === v) || (typeof v === "string" && /^c:[1-9]\d{0,9}$/.test(v));
/** 커스텀 이모지 반응이면 그 이모지 id */
export const customEmojiIdOf = (key: ReactionKey): number | null => (key.startsWith("c:") ? Number(key.slice(2)) : null);

/** 누가 어떤 반응을 눌렀는지. 누른 순서. 커스텀 이모지면 emojiName 에 이름이 온다. */
export type Reaction = { key: ReactionKey; userId: number; userName: string | null; emojiName?: string | null };

// ---------- 커스텀 이모지 ----------

/** 이름에 쓸 수 있는 글자: 영문 소문자·숫자·_·한글(완성형과 자모). 정규식 문자 집합 안에 넣어 쓴다. */
export const CUSTOM_EMOJI_NAME_CHARS = "a-z0-9_ㄱ-ㅎㅏ-ㅣ가-힣";
export const CUSTOM_EMOJI_NAME_RE = new RegExp(`^[${CUSTOM_EMOJI_NAME_CHARS}]{1,32}$`);
/** 글 속의 :이름: */
export const customEmojiTokenRe = () => new RegExp(`:([${CUSTOM_EMOJI_NAME_CHARS}]{1,32}):`, "g");
export const CUSTOM_EMOJI_CATEGORY_MAX = 20;
export const CUSTOM_EMOJI_MAX_MB = 2;

/** 회원이 올린 커스텀 이모지 */
export type CustomEmoji = {
  id: number;
  name: string;
  category: string;
  /** 크게 노출: 글 속에서 64x64 안에 맞춰 크게 보인다 */
  big: boolean;
  createdBy: number | null;
  createdByName: string | null;
};
export const customEmojiUrl = (id: number) => `/api/emojis/${id}`;
/** 메모·메모 댓글을 반응과 함께 */
export type Reacted<T> = T & { reactions: Reaction[] };

/** PDF 메모에 단 댓글 */
export type DocumentMemoComment = {
  id: number;
  body: string;
  authorId: number | null;
  authorName: string | null;
  createdAt: string;
};

/** 핀으로 붙이는 메모와 그 댓글 (PDF·아카이브 공용) */
export type MemoThread = {
  id: number;
  body: string;
  authorId: number | null;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
  /** 오래된 순 */
  comments: DocumentMemoComment[];
};

/** PDF 쪽 위의 한 점에 단 메모. x, y 는 쪽 너비/높이에 대한 비율(0~1). */
export type DocumentMemo = Omit<MemoThread, "comments"> & {
  comments: Reacted<DocumentMemoComment>[];
  reactions: Reaction[];
  page: number;
  x: number;
  y: number;
};

export type DocumentAnnotations = { bookmarks: DocumentBookmark[]; memos: DocumentMemo[] };

// ---------- 투두 ----------

export const TODO_MAX_LENGTH = 200;
export const TODO_LINE_MAX_LENGTH = 100;
export const TODO_IMAGES_MAX = 20;
export const TODO_LINES_MAX = 100;
export const TODO_GIFT_NAME_MAX = 30;
export const TODO_GIFTS_MAX = 50;

/** rewarded: 잠근 채 100% 를 해내 선물을 받은 회차의 할 일. 이게 남아 있으면 다시 잠글 수 없다. */
export type Todo = { id: number; body: string; done: boolean; rewarded: boolean };

/** 받은 선물(= 잠근 목록을 100% 해낸 기록). 준비된 선물이 없던 회차는 name/imageUrl 이 null */
export type TodoReceivedGift = { id: number; name: string | null; imageUrl: string | null; receivedAt: string };

/** 상대 캐릭터에게 준비해 둔 선물 (편집 화면) */
export type TodoGift = { id: number; name: string; imageUrl: string };

/** 잠근 목록을 100% 해냈을 때 캐릭터가 건네는 것 */
export type TodoReward = { line: string; gift: TodoReceivedGift };

export type TodoCharacterImage = { id: number; url: string };
export type TodoCharacterLine = { id: number; body: string };

/** 투두 화면의 한 칸: 한 계정의 목록과 그 계정의 캐릭터 */
export type TodoColumn = {
  userId: number;
  name: string;
  /** 날마다 새로 시작하면 true, 계속 두면 false */
  daily: boolean;
  todos: Todo[];
  /** 잠금 중이면 100% 가 될 때까지 할 일을 추가·삭제할 수 없다 */
  locked: boolean;
  /** 받은 선물, 최근 것부터 */
  gifts: TodoReceivedGift[];
  images: TodoCharacterImage[];
  /** 캐릭터를 누를 때 나는 소리 */
  sound: TodoSound;
  /** 캐릭터를 누를 때 튀어나오는 파티클 */
  particle: TodoParticle;
};

export function todoImageUrl(id: number, updatedAt: Date) {
  return `/api/todo/images/${id}?v=${updatedAt.getTime()}`;
}

/**
 * 투두 캐릭터를 누를 때 고를 수 있는 소리. 파일은 public/sfx 에 있다.
 * Mixkit(Mixkit Sound Effects Free License)·Pixabay(Pixabay Content License) — 둘 다 출처 표기 불필요.
 */
export const TODO_SOUNDS = [
  { key: "low", label: "사운드 1", src: "/sfx/pop-low.mp3" }, // Mixkit #2354 Message pop alert
  { key: "dry", label: "사운드 2", src: "/sfx/pop-dry.mp3" }, // Mixkit #2356 Dry pop up notification alert
  { key: "water", label: "사운드 3", src: "/sfx/pop-water.mp3" }, // Mixkit #1317 Water bubble
  { key: "tick", label: "사운드 4", src: "/sfx/pop-tick.mp3" }, // Mixkit #3192 Egg bubble pop
  { key: "ball", label: "사운드 5", src: "/sfx/pop-ball.mp3" }, // Mixkit #2073 Game ball tap
  { key: "soft", label: "사운드 6", src: "/sfx/pop-soft.mp3" }, // Pixabay 433612 Soft pop SFX (OxidVideos)
  { key: "clean", label: "사운드 7", src: "/sfx/pop-clean.mp3" }, // Pixabay 467466 Clean Minimal Pop (DRAGON-STUDIO)
  { key: "bubble", label: "사운드 8", src: "/sfx/pop-bubble.mp3" }, // Pixabay 351337 Bubble Pop 06 (Universfield)
] as const;

/** 소리 key. "random" 이면 TODO_SOUNDS 중 무작위, "none" 이면 소리 없음 */
export type TodoSound = (typeof TODO_SOUNDS)[number]["key"] | "random" | "none";

export function isTodoSound(v: unknown): v is TodoSound {
  return v === "random" || v === "none" || TODO_SOUNDS.some((s) => s.key === v);
}

/** 파티클이 움직이는 방식 (lib/particles.ts). rise: 둥실 떠오름, burst: 사방으로 터짐, fountain: 튀어 올랐다 떨어짐, pop: 하나가 크게 뿅 (표정 말풍선 시트 emotes.png 는 파티클이 아니라 캐릭터가 가만히 있을 때 쓴다) */
export type TodoParticleMotion = "rise" | "burst" | "fountain" | "pop";

/**
 * 투두 캐릭터를 누를 때 고를 수 있는 파티클. 이미지는 public/particles 의 16x16 도트 스프라이트 시트(칸이 가로로 이어짐).
 * 출처: GrafxKid "Mini FX, Items & UI" (https://grafxkid.itch.io/mini-fx-items-ui) — CC0 1.0, 출처 표기 불필요.
 * play: loop 는 칸을 계속 넘기며 움직이고(돌아가는 하트·동전), once 는 한 번 재생한다(반짝임·연기). 없으면 칸 중 하나를 무작위로 고른다.
 */
export const TODO_PARTICLES = [
  { key: "heart", label: "하트", src: "/particles/heart.png", frames: 4, motion: "rise", play: "loop" },
  { key: "sparkle", label: "반짝반짝", src: "/particles/sparkle-yellow.png", frames: 5, motion: "burst", play: "once" },
  { key: "twinkle", label: "달빛 반짝", src: "/particles/sparkle-blue.png", frames: 5, motion: "burst", play: "once" },
  { key: "coin", label: "동전", src: "/particles/coin.png", frames: 4, motion: "fountain", play: "loop" },
  { key: "fruit", label: "과일", src: "/particles/fruits.png", frames: 7, motion: "fountain" },
  { key: "candy", label: "사탕", src: "/particles/candies.png", frames: 3, motion: "burst" },
  { key: "ice-cream", label: "아이스크림", src: "/particles/ice-cream.png", frames: 4, motion: "rise" },
  { key: "present", label: "선물 상자", src: "/particles/presents.png", frames: 3, motion: "fountain" },
  { key: "poof", label: "뭉게", src: "/particles/poof.png", frames: 8, motion: "pop", play: "once", icon: 3 },
] as const satisfies readonly {
  key: string;
  label: string;
  src: string;
  frames: number;
  motion: TodoParticleMotion;
  play?: "loop" | "once";
  /** 편집 화면 버튼에 보여 줄 칸 (기본 0) */
  icon?: number;
}[];

export type TodoParticleDef = (typeof TODO_PARTICLES)[number];

/** 파티클 key. "random" 이면 TODO_PARTICLES 중 무작위, "none" 이면 없음. 기본은 하트 */
export type TodoParticle = TodoParticleDef["key"] | "random" | "none";
export const DEFAULT_TODO_PARTICLE: TodoParticle = "heart";

export function isTodoParticle(v: unknown): v is TodoParticle {
  return v === "random" || v === "none" || TODO_PARTICLES.some((p) => p.key === v);
}

// ---------- 게시판 ----------

export const BOARD_TITLE_MAX = 100;
export const BOARD_RAW_MAX = 500_000;
export const BOARD_SPEAKER_LABEL_MAX = 40;
export const BOARD_COMMENT_MAX = 1000;
/** 게시물 하나에 거는 링크 수와 이름·주소 길이 */
export const BOARD_LINKS_MAX = 5;
/** 로그 글·핸드아웃 하나에 거는 링크 수 (+ 로 계속 더할 수 있게 넉넉히) */
export const LOG_LINKS_MAX = 30;
export const BOARD_LINK_LABEL_MAX = 40;
export const BOARD_LINK_URL_MAX = 2000;

export const BOARD_CATEGORY_MAX = 20;
export const BOARD_TAG_MAX = 20;
export const BOARD_TAGS_MAX = 20;

export type BoardCategory = { id: number; name: string };
export type BoardTag = { id: number; name: string };

export type BoardPostSummary = {
  id: number;
  /** 이 글이 속한 게시판 */
  spaceId: number;
  title: string;
  format: ChatFormat;
  authorId: number | null;
  authorName: string | null;
  createdAt: string;
  commentCount: number;
  memoCount: number;
  category: BoardCategory | null;
  /** 이름 순 */
  tags: BoardTag[];
  /** 섬네일 리스트에서 쓰는 섬네일 (없으면 null) */
  thumbId: number | null;
  /** 비밀글 */
  secret: boolean;
  /** 보는 사람이 읽을 수 없는 비밀글 (목록에서 제목 등을 가렸다) */
  locked?: boolean;
};

/** 게시물에 거는 링크. label 이 비면 주소를 그대로 보인다. */
export type BoardLink = { label: string; url: string };

export type BoardPost = BoardPostSummary & { raw: string; speakers: ChatSpeaker[]; links: BoardLink[]; updatedAt: string };

/** 아카이브 반응을 다는 대상 */
export type BoardReactionTarget = { kind: "comment" | "memo" | "memoComment"; id: number };

/** 대화 위에 핀으로 붙인 메모. itemIndex 번째 줄 상자 안의 비율 자리(x, y). */
export type BoardMemo = Omit<MemoThread, "comments"> & {
  comments: Reacted<DocumentMemoComment>[];
  reactions: Reaction[];
  itemIndex: number;
  x: number;
  y: number;
};

export type BoardComment = {
  id: number;
  body: string;
  authorId: number | null;
  authorName: string | null;
  createdAt: string;
  reactions: Reaction[];
};

// ---------- WORLD ----------

export const WORLD_TITLE_MAX = 100;
export const WORLD_COMMENT_MAX = 1000;
export const WORLD_TEMPLATE_NAME_MAX = 30;
export const WORLD_FIELDS_MAX = 60;
export const WORLD_FIELD_TITLE_MAX = 50;
export const WORLD_TEXT_MAX = 500;
export const WORLD_LONGTEXT_MAX = 20_000;
export const WORLD_LIST_MAX = 50;
export const WORLD_LIST_ITEM_MAX = 200;
export const WORLD_URL_MAX = 2000;
export const WORLD_IMAGES_PER_FIELD = 20;

/** 필드 종류. 글을 쓸 때 이 순서로 "추가" 버튼이 놓인다. */
export const WORLD_FIELD_TYPES = [
  { type: "heading", label: "소제목" },
  { type: "text", label: "단문" },
  { type: "longtext", label: "장문" },
  { type: "image", label: "이미지" },
  { type: "link", label: "링크" },
  { type: "list", label: "목록" },
] as const;
export type WorldFieldType = (typeof WORLD_FIELD_TYPES)[number]["type"];

/** 칸 너비(4칸 중)·높이(행 수) */
export type WorldSpan = 1 | 2 | 3 | 4;

type FieldBase = { id: string; title: string; span: WorldSpan; rows: WorldSpan };
export type WorldField =
  | (FieldBase & { type: "heading" })
  | (FieldBase & { type: "text" | "longtext"; text: string })
  | (FieldBase & { type: "list"; items: string[] })
  | (FieldBase & { type: "link"; url: string; label: string })
  | (FieldBase & { type: "image"; images: number[] });

/** 템플릿에 담기는 필드 구성 (값 없음) */
export type WorldFieldShape = Pick<FieldBase, "title" | "span" | "rows"> & { type: WorldFieldType };

export type WorldCategory = { id: number; name: string };
/** 세계의 분류: 글이 속한 세계. 글 연결은 같은 분류 안에서만 한다. */
export type WorldRealm = { id: number; name: string };

export const WORLD_IMPORTANCE_MIN = 1;
export const WORLD_IMPORTANCE_MAX = 5;
export const WORLD_LINKS_MAX = 50;
export const WORLD_LINK_LABEL_MAX = 20;

/** 글 연결 고르기에 쓰는 짧은 글 정보 */
export type WorldPostRef = { id: number; title: string; realmId: number | null };
/** 연결된 글과 그 연결의 키워드 (없으면 빈 문자열) */
export type WorldLinkRef = WorldPostRef & { label: string; secret?: boolean };
/** 연관성 보드의 선 한 줄. a < b */
export type WorldLink = { a: number; b: number; label: string };
export type WorldTag = { id: number; name: string };
export type WorldTemplate = { id: number; name: string; fields: WorldFieldShape[] };

export type WorldPostSummary = {
  id: number;
  /** 이 글이 속한 게시판 */
  spaceId: number;
  title: string;
  authorId: number | null;
  authorName: string | null;
  createdAt: string;
  commentCount: number;
  memoCount: number;
  category: WorldCategory | null;
  realm: WorldRealm | null;
  /** 1~5, 높을수록 중요 */
  importance: number;
  /** 이름 순 */
  tags: WorldTag[];
  /** 섬네일 리스트에서 쓰는 섬네일 (없으면 null). 필드의 첫 이미지인 thumb 와 다르다 */
  thumbId: number | null;
  /** 연관성 보드 위 자리 (옮긴 적 없으면 null) */
  boardX: number | null;
  boardY: number | null;
  /** 첫 이미지 (없으면 포스트잇으로 보인다) */
  thumb: number | null;
  /** 앞쪽 글 필드에서 뽑은 짧은 글 */
  excerpt: string;
  /** 비밀글 */
  secret: boolean;
  /** 보는 사람이 읽을 수 없는 비밀글 (목록에서 제목 등을 가렸다) */
  locked?: boolean;
};

export type WorldPost = Omit<WorldPostSummary, "thumb" | "excerpt" | "boardX" | "boardY"> & {
  fields: WorldField[];
  updatedAt: string;
  /** 연결된 글 (제목 순) */
  links: WorldLinkRef[];
};

export type WorldComment = DocumentMemoComment;

/** 필드(fieldId) 상자 안의 비율 자리(x, y)에 붙인 메모 */
export type WorldMemo = MemoThread & { fieldId: string; x: number; y: number };

/** WORLD 이미지 한 장의 주소. 너비는 갤러리와 같은 목록에서만 고른다. */
export function worldImageUrl(id: number, width?: (typeof GALLERY_WIDTHS)[number]) {
  return width ? `/api/world/images/${id}?w=${width}` : `/api/world/images/${id}`;
}
