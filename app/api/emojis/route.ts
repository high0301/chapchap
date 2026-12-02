import { listCustomEmojis } from "@/lib/emojis";
import { json, viewerRoute } from "@/lib/http";

// 반응 고르기 창이 처음 열릴 때 읽어 가는 커스텀 이모지 목록
export const GET = viewerRoute("home", async () => json(await listCustomEmojis()));
