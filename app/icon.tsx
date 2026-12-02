import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { LogoTile, logoTileProps } from "@/lib/logo";

// 브라우저 탭 아이콘(파비콘). 배포용: Settings 의 로고·색을 쓰므로 요청 시점에 그린다.
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default async function Icon() {
  await connection();
  return new ImageResponse(<LogoTile size={64} {...await logoTileProps()} />, size);
}
