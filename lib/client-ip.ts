import "server-only";

// 실제 클라이언트 IP 를 어느 헤더에서 읽을지는 앞단 프록시에 따라 다르다.
//  - Caddy (docker-compose.yml): X-Forwarded-For 를 실제 IP 로 덮어쓴다 → 기본값
//  - Railway: X-Real-IP 를 준다 → Railway 에서 돌면 자동으로 x-real-ip (CLIENT_IP_HEADER 로 바꿀 수 있다)
// 프록시가 덮어쓰지 않는 헤더를 고르면 클라이언트가 IP 를 속일 수 있으니 주의.
export function clientIp(headers: Headers) {
  const fallback = process.env.RAILWAY_ENVIRONMENT_ID ? "x-real-ip" : "x-forwarded-for";
  const name = (process.env.CLIENT_IP_HEADER || fallback).toLowerCase();
  const value = headers.get(name);
  if (!value) return "unknown";
  return value.split(",")[0].trim().slice(0, 64) || "unknown";
}
