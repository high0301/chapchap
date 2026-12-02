// 기본 로고(둥근 사각형) 모양. public/logo.svg 와 같은 그림이다. (배포용: Settings 에서 다른 로고를 올릴 수 있다)

const PATH =
  "M21 12h18a9 9 0 0 1 9 9v18a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9V21a9 9 0 0 1 9-9Z";

/** next/og 의 ImageResponse 안에서 <img src> 로 쓰는 로고 그림 */
export function logoDataUrl(color = "#1e2a46") {
  const svg = `<svg viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"><path fill="${color}" d="${PATH}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/**
 * 바탕색 가운데 로고. 홈 화면 아이콘이 둥글게 잘려도 남도록 여백을 넉넉히 둔다.
 * 배포용: 색은 Settings 의 테마, 그림은 Settings 에서 올린 로고(PNG data URL)가 있으면 그것을 쓴다.
 */
export function LogoTile({
  size,
  paper = "#fbf8f2",
  ink = "#1e2a46",
  image,
}: {
  size: number;
  paper?: string;
  ink?: string;
  image?: string | null;
}) {
  const logo = Math.round(size * (image ? 0.68 : 0.56));
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: paper,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image ?? logoDataUrl(ink)} width={logo} height={logo} alt="" />
    </div>
  );
}

/** 아이콘을 그릴 때 쓰는 Settings 값 (테마 색, 올린 로고) */
export async function logoTileProps() {
  const { getSiteSettings, getLogo } = await import("./site-settings");
  const s = await getSiteSettings();
  const png = s.logoVersion ? await getLogo() : null;
  return {
    paper: s.theme.paper,
    ink: s.theme.ink,
    image: png ? `data:image/png;base64,${png.toString("base64")}` : null,
  };
}

/** 투두 앱 아이콘: 진한 바탕 가운데 흰 체크 표시. 기존 앱 아이콘과 홈 화면에서 구분되게 한다. */
export function TodoTile({ size }: { size: number }) {
  const mark = Math.round(size * 0.5);
  const svg = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4.5 12.5 9.5 17.5 19.5 7" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#1e2a46",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} width={mark} height={mark} alt="" />
    </div>
  );
}
