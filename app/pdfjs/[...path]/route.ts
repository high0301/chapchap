import { readFile } from "node:fs/promises";
import path from "node:path";

// PDF 뷰어(pdf.js)가 한글 등 CJK 글꼴 인코딩(cMaps)과 표준 글꼴을 읽어 가는 곳.
// 설치된 pdfjs-dist 의 파일을 그대로 내보내서 버전이 늘 맞는다. (CSP 때문에 외부 CDN 은 쓰지 않는다)
const ROOT = path.join(process.cwd(), "node_modules", "pdfjs-dist");
const DIRS = new Set(["cmaps", "standard_fonts"]);

export async function GET(_req: Request, ctx: RouteContext<"/pdfjs/[...path]">) {
  const [dir, file, ...rest] = (await ctx.params).path;
  if (!DIRS.has(dir) || !file || rest.length || !/^[\w-][\w.-]*$/.test(file)) return new Response("Not found", { status: 404 });
  let body: Buffer;
  try {
    body = await readFile(path.join(ROOT, dir, file));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=604800" },
  });
}
