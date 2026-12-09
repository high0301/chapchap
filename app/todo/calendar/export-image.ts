// 한 달 캘린더를 자랑용 PNG 한 장으로 그린다. 화면을 캡처하지 않고 캔버스에 직접 그려서
// 화면 크기·스크롤과 상관없이 늘 같은 모양으로 나온다. 색과 글꼴은 사이트 테마(CSS 변수)를 따른다.

import {
  DEFAULT_TODO_STAMP,
  challengeStatus,
  daysInMonth,
  levelOf,
  stampView,
  weekdayOf,
  type CalendarData,
  type StampView,
} from "@/lib/challenge-shared";

const WIDTH = 1080;
const PAD = 56;
const CELL = (WIDTH - PAD * 2) / 7;
/** 도트 그림(16px)을 키우는 배율. 정수배여야 픽셀이 고르다 */
const DOT_SCALE = 4;

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * 사이트 테마 색을 캔버스에 쓸 수 있는 값으로 읽는다.
 * 배포용 테마의 색 변수는 color-mix(var(...)) 처럼 다른 변수를 섞은 식이라 변수 값을 그대로 쓰면 캔버스가 못 알아듣는다.
 * 그래서 보이지 않는 요소에 색을 입혀 브라우저가 계산한 rgb 값을 받아 온다.
 */
function theme() {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.appendChild(probe);
  const v = (name: string, fallback: string) => {
    probe.style.color = fallback;
    probe.style.color = `var(${name}, ${fallback})`;
    return getComputedStyle(probe).color || fallback;
  };
  const colors = {
    paper: v("--color-paper", "#ffffff"),
    ink: v("--color-ink", "#1d1d1f"),
    soft: v("--color-ink-soft", "#3a3a3d"),
    muted: v("--color-muted", "#6b6b70"),
    wash: v("--color-wash", "#f5f5f6"),
    sunday: v("--color-danger", "#e0393e"),
    accent: v("--color-point", "#1d1d1f"),
    font: getComputedStyle(document.body).fontFamily || "sans-serif",
  };
  probe.remove();
  return colors;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

const loaded = new Map<string, Promise<HTMLImageElement | null>>();
function loadImage(src: string) {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    loaded.set(src, p);
  }
  return p;
}

/**
 * 도장 그림 하나를 (cx, cy) 가운데에 그린다.
 * 도트 그림은 DOT_SCALE 배로 또렷하게, 올린 도트 그림(pixel)은 정수배로, 나머지는 max 안에 비율을 지켜 담는다.
 * fill 이면 원본 크기와 상관없이 max 에 꽉 차게 그린다(할 일 도장).
 * corner 면 (cx, cy) 를 그림의 오른쪽 아래 모서리로 삼는다(챌린지 도장).
 */
async function drawStamp(
  ctx: CanvasRenderingContext2D,
  view: StampView,
  cx: number,
  cy: number,
  max: number,
  { fill = false, alpha = 1, corner = false } = {},
) {
  const img = await loadImage(view.src);
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (view.kind === "dot") {
    const cell = img.naturalWidth / view.frames;
    const scale = Math.max(1, Math.min(DOT_SCALE, Math.floor(max / cell)));
    const size = fill ? Math.floor(max / cell) * cell || cell : cell * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, view.frame * cell, 0, cell, img.naturalHeight, Math.round(cx - (corner ? size : size / 2)), Math.round(cy - (corner ? size : size / 2)), size, size);
  } else {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    let scale: number;
    if (view.pixel) {
      ctx.imageSmoothingEnabled = false;
      scale = Math.max(1, Math.floor(max / Math.max(w, h)));
      if (!fill) scale = Math.min(scale, DOT_SCALE / 2);
    } else {
      ctx.imageSmoothingQuality = "high";
      scale = fill ? max / Math.max(w, h) : Math.min(1.5, max / Math.max(w, h));
    }
    const dw = w * scale;
    const dh = h * scale;
    ctx.drawImage(img, Math.round(cx - (corner ? dw : dw / 2)), Math.round(cy - (corner ? dh : dh / 2)), dw, dh);
  }
  ctx.restore();
}

function ellipsis(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

/** y년 m월 캘린더를 PNG Blob 으로 그린다 */
export async function renderCalendarImage(data: CalendarData, y: number, m: number, name: string): Promise<Blob> {
  await document.fonts?.ready;
  const t = theme();
  const font = (size: number, weight = 400) => `${weight} ${size}px ${t.font}`;
  const views = (key: string) => stampView(key, data.stampImages);
  const todoViews = (key: string) => stampView(key, data.stampImages, DEFAULT_TODO_STAMP);

  const prefix = `${y}-${pad2(m)}`;
  const lead = weekdayOf(`${prefix}-01`);
  const count = daysInMonth(y, m);
  const rows = Math.ceil((lead + count) / 7);
  const stamps = new Map(data.stamps.map((s) => [s.day, s.stamp]));
  const todoCount = data.stamps.filter((s) => s.day.startsWith(prefix)).length;
  // 이번 달에 도장이 하나라도 찍힌 챌린지 (아래 목록)
  const monthChallenges = data.challenges.filter((c) => c.checks.some((d) => d.startsWith(prefix)));

  const HEAD = 190;
  const WEEK_H = 44;
  const gridTop = PAD + HEAD + WEEK_H;
  const gridH = rows * CELL;
  const LIST_ROW = 64;
  const listH = monthChallenges.length ? 70 + monthChallenges.length * LIST_ROW : 0;
  const height = gridTop + gridH + listH + PAD + 40;

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.textBaseline = "alphabetic";

  // ---------- 머리: 이름 · 레벨 / 년월 / 이번 달 도장 수 ----------
  const { level } = levelOf(data.xp);
  ctx.fillStyle = t.muted;
  ctx.font = font(26, 500);
  ctx.textAlign = "left";
  ctx.fillText(ellipsis(ctx, `${name}의 캘린더`, WIDTH - PAD * 2 - 160), PAD, PAD + 26);
  ctx.textAlign = "right";
  ctx.fillStyle = t.ink;
  ctx.font = font(30, 700);
  ctx.fillText(`Lv.${level}`, WIDTH - PAD, PAD + 28);

  ctx.textAlign = "left";
  ctx.font = font(84, 700);
  ctx.fillText(`${y}. ${pad2(m)}`, PAD, PAD + 118);

  ctx.font = font(26);
  ctx.fillStyle = t.soft;
  const summary = `할 일 100% 도장 ${todoCount}개  ·  챌린지 도장 ${monthChallenges.reduce(
    (n, c) => n + c.checks.filter((d) => d.startsWith(prefix)).length,
    0,
  )}개`;
  ctx.fillText(summary, PAD, PAD + 166);

  // ---------- 요일 ----------
  ctx.textAlign = "center";
  ctx.font = font(22, 500);
  ["일", "월", "화", "수", "목", "금", "토"].forEach((w, i) => {
    ctx.fillStyle = i === 0 ? t.sunday : t.muted;
    ctx.fillText(w, PAD + CELL * i + CELL / 2, PAD + HEAD + 30);
  });

  // ---------- 칸: 선 대신 둥근 타일 (배포용 테마) ----------
  ctx.fillStyle = t.wash;
  for (let d = 1; d <= count; d++) {
    const idx = lead + d - 1;
    roundRect(ctx, PAD + (idx % 7) * CELL + 3, gridTop + Math.floor(idx / 7) * CELL + 3, CELL - 6, CELL - 6, 14);
  }

  const jobs: Promise<void>[] = [];
  const dateLabels: (() => void)[] = [];
  for (let d = 1; d <= count; d++) {
    const day = `${prefix}-${pad2(d)}`;
    const idx = lead + d - 1;
    const x = PAD + (idx % 7) * CELL;
    const yy = gridTop + Math.floor(idx / 7) * CELL;
    const marks = data.challenges.filter((c) => c.checks.includes(day)).slice(0, 3);
    const todo = stamps.get(day);
    // 할 일 도장(아래) → 챌린지 도장(위) 순서로 그려야 하므로 칸마다 차례로 그린다
    jobs.push(
      (async () => {
        if (todo) {
          // 칸 가득 배경으로, 조금 연하게
          await drawStamp(ctx, todoViews(todo), x + CELL / 2, yy + CELL / 2, CELL * 0.76, { fill: true, alpha: 0.6 });
        }
        const n = marks.length;
        // 화면과 같게 원본 크기로 칸의 오른쪽 아래에 찍는다. 칸의 1/4(가로·세로 절반)보다 크면 줄이고, 여럿이면 왼쪽 위로 비껴 찍는다
        const box = CELL * 0.5;
        for (let i = 0; i < n; i++) {
          const off = CELL * ((4 + i * 6) / 100);
          await drawStamp(ctx, views(marks[i].icon), x + CELL - off, yy + CELL - off, box, { corner: true });
        }
      })(),
    );
    dateLabels.push(() => {
      const today = day === data.today;
      ctx.font = font(22, today ? 700 : 500);
      ctx.textAlign = "center";
      const cx = x + 22;
      const cy = yy + 26;
      if (today) {
        ctx.fillStyle = t.ink;
        ctx.beginPath();
        ctx.arc(cx, cy - 7, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = t.paper;
      } else {
        ctx.fillStyle = weekdayOf(day) === 0 ? t.sunday : day > data.today ? t.muted : t.ink;
      }
      ctx.fillText(String(d), cx, cy);
    });
  }
  await Promise.all(jobs);
  // 날짜는 도장보다 위에
  dateLabels.forEach((f) => f());

  // ---------- 이번 달 챌린지 ----------
  if (monthChallenges.length) {
    let yy = gridTop + gridH + 56;
    ctx.textAlign = "left";
    ctx.fillStyle = t.muted;
    ctx.font = font(22, 600);
    ctx.fillText("CHALLENGE", PAD, yy);
    yy += 22;
    for (const c of monthChallenges) {
      await drawStamp(ctx, views(c.icon), PAD + 24, yy + LIST_ROW / 2, 48);
      const status = challengeStatus(c, data.today);
      ctx.fillStyle = t.ink;
      ctx.font = font(28, 600);
      ctx.textAlign = "left";
      ctx.fillText(ellipsis(ctx, c.title, WIDTH - PAD * 2 - 300), PAD + 68, yy + LIST_ROW / 2 + 10);
      // 오른쪽: 진행 막대 + 도장 수
      const barW = 150;
      const bx = WIDTH - PAD - barW - 90;
      const by = yy + LIST_ROW / 2 - 5;
      ctx.fillStyle = t.wash;
      roundRect(ctx, bx, by, barW, 10, 5);
      const done = Math.min(1, c.checks.length / c.goal);
      ctx.fillStyle = t.accent;
      if (done > 0) roundRect(ctx, bx, by, Math.max(10, barW * done), 10, 5);
      ctx.textAlign = "right";
      ctx.font = font(24, status === "success" ? 700 : 500);
      ctx.fillStyle = status === "success" ? t.accent : t.soft;
      ctx.fillText(status === "success" ? "성공!" : `${c.checks.length}/${c.goal}`, WIDTH - PAD, yy + LIST_ROW / 2 + 9);
      yy += LIST_ROW;
    }
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"),
  );
}

/** 그린 이미지를 파일로 내려받는다. 휴대폰처럼 파일 공유가 되면 공유 시트를 연다. */
export async function saveCalendarImage(data: CalendarData, y: number, m: number, name: string) {
  const blob = await renderCalendarImage(data, y, m, name);
  const filename = `calendar-${y}-${pad2(m)}.png`;
  const file = new File([blob], filename, { type: "image/png" });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
