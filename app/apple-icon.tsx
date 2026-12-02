import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { LogoTile, logoTileProps } from "@/lib/logo";

// iOS 홈 화면에 추가할 때 쓰는 아이콘. 배포용: Settings 의 로고·색을 쓰므로 요청 시점에 그린다.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  await connection();
  return new ImageResponse(<LogoTile size={180} {...await logoTileProps()} />, size);
}
