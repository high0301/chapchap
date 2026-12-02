import { ImageResponse } from "next/og";
import { TodoTile } from "@/lib/logo";

export function generateStaticParams() {
  return [{ size: "180" }, { size: "192" }, { size: "512" }];
}

// 투두 앱(홈 화면) 아이콘
export async function GET(_req: Request, ctx: RouteContext<"/icons/todo/[size]">) {
  const raw = Number((await ctx.params).size);
  const size = raw === 180 || raw === 512 ? raw : 192;
  return new ImageResponse(<TodoTile size={size} />, { width: size, height: size });
}
