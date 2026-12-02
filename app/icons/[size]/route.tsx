import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { LogoTile, logoTileProps } from "@/lib/logo";

// 홈 화면(PWA) 아이콘. 배포용: Settings 의 로고·색을 쓰므로 요청 시점에 그린다.
export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  await connection();
  const size = (await ctx.params).size === "512" ? 512 : 192;
  return new ImageResponse(<LogoTile size={size} {...await logoTileProps()} />, { width: size, height: size });
}
