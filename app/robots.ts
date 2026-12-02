import type { MetadataRoute } from "next";

// 비공개 사이트라 모든 크롤러의 접근을 막는다.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
