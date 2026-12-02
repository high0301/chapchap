import { TODO_PARTICLES, type TodoParticle, type TodoParticleDef } from "./types";

/**
 * 투두 캐릭터를 누른 자리에서 도트 파티클을 튀긴다. 고를 수 있는 파티클은 lib/types.ts TODO_PARTICLES.
 * 화면 위에 고정된 투명 층 하나에 작은 div 를 띄우고, Web Animations 로 움직인 뒤 지운다.
 * 스프라이트 시트는 16px 칸이 가로로 이어져 있어 background-position 으로 칸을 고르거나 넘긴다.
 */

const CELL = 16;
/** 도트가 뭉개지지 않도록 정수배로 키운다 */
const SCALE = 2;
const POP_SCALE = 4;

let layer: HTMLDivElement | null = null;
let lastRandom = -1;

function getLayer() {
  if (layer?.isConnected) return layer;
  layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "60", overflow: "hidden" });
  document.body.appendChild(layer);
  return layer;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function pick(kind: TodoParticle): TodoParticleDef | null {
  if (kind === "none") return null;
  const found = TODO_PARTICLES.find((p) => p.key === kind);
  if (found) return found;
  // random: 직전과 다른 하나
  let i = Math.floor(Math.random() * TODO_PARTICLES.length);
  if (i === lastRandom) i = (i + 1) % TODO_PARTICLES.length;
  lastRandom = i;
  return TODO_PARTICLES[i];
}

/** (x, y) 를 가운데로 하는 스프라이트 하나. 움직이는 시트가 아니면 칸 하나를 무작위로 고른다. */
function sprite(def: TodoParticleDef, x: number, y: number, scale: number) {
  const size = CELL * scale;
  const el = document.createElement("div");
  const frame = "play" in def ? 0 : Math.floor(Math.random() * def.frames);
  Object.assign(el.style, {
    position: "absolute",
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    backgroundImage: `url(${def.src})`,
    backgroundSize: `${def.frames * size}px ${size}px`,
    backgroundPosition: `${-frame * size}px 0`,
    backgroundRepeat: "no-repeat",
    imageRendering: "pixelated",
    willChange: "transform, opacity",
  });
  getLayer().appendChild(el);

  // 칸 넘기기: loop 는 끝날 때까지 계속, once 는 움직임 길이에 맞춰 한 번
  let frames: Animation | null = null;
  const playFrames = (duration: number) => {
    if (!("play" in def)) return;
    const loop = def.play === "loop";
    frames = el.animate([{ backgroundPositionX: "0px" }, { backgroundPositionX: `${-def.frames * size}px` }], {
      duration: loop ? 90 * def.frames : duration,
      iterations: loop ? Infinity : 1,
      easing: `steps(${def.frames})`,
      fill: "forwards",
    });
  };
  const move = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    playFrames(Number(options.duration));
    const a = el.animate(keyframes, { fill: "both", ...options });
    a.finished.then(
      () => {
        frames?.cancel();
        el.remove();
      },
      () => el.remove(),
    );
  };
  return move;
}

/** 둥실 떠오르며 좌우로 흔들리다 사라진다 (하트·아이스크림) */
function rise(def: TodoParticleDef, x: number, y: number) {
  for (let i = 0; i < 5; i++) {
    const move = sprite(def, x + rand(-22, 22), y + rand(-6, 6), SCALE);
    const up = rand(80, 130);
    const sway = rand(10, 22) * (Math.random() < 0.5 ? -1 : 1);
    move(
      [
        { transform: "translate(0, 0) scale(0.4)", opacity: 0 },
        { transform: `translate(${sway}px, ${-up * 0.35}px) scale(1.1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${-sway * 0.6}px, ${-up * 0.7}px) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${sway * 0.4}px, ${-up}px) scale(0.8)`, opacity: 0 },
      ],
      { duration: rand(950, 1300), delay: i * 70, easing: "cubic-bezier(0.25, 0.6, 0.4, 1)" },
    );
  }
}

/** 누른 자리에서 사방으로 터진다 (반짝임·사탕) */
function burst(def: TodoParticleDef, x: number, y: number) {
  const count = 8;
  const offset = Math.random() * Math.PI;
  // 반짝임(칸을 한 번 재생하는 시트)은 천천히 번지듯 퍼지고, 사탕은 빠르게 돌며 튄다.
  const sparkle = "play" in def;
  for (let i = 0; i < count; i++) {
    const move = sprite(def, x, y, SCALE);
    const angle = offset + (i / count) * Math.PI * 2 + rand(-0.25, 0.25);
    const dist = sparkle ? rand(40, 70) : rand(45, 80);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    if (sparkle) {
      // 처음부터 끝까지 고르게 감속하며 퍼지고, 마지막에 조금 떠오르며 서서히 사라진다.
      move(
        [
          { transform: "translate(0, 0) scale(0.5)", opacity: 0 },
          { transform: `translate(${dx * 0.45}px, ${dy * 0.45}px) scale(1)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${dx * 0.8}px, ${dy * 0.8 - 4}px) scale(1)`, opacity: 0.9, offset: 0.65 },
          { transform: `translate(${dx}px, ${dy - 10}px) scale(0.8)`, opacity: 0 },
        ],
        { duration: rand(1400, 1800), delay: i * 30, easing: "cubic-bezier(0.33, 0.1, 0.25, 1)" },
      );
      continue;
    }
    const turn = rand(-200, 200);
    move(
      [
        { transform: "translate(0, 0) scale(0.3) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.8}px, ${dy * 0.8}px) scale(1.1) rotate(${turn * 0.7}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.6) rotate(${turn}deg)`, opacity: 0 },
      ],
      { duration: rand(600, 800), easing: "cubic-bezier(0.15, 0.7, 0.3, 1)" },
    );
  }
}

/** 위로 튀어 올랐다가 중력처럼 떨어진다 (동전·과일·선물 상자) */
function fountain(def: TodoParticleDef, x: number, y: number) {
  const spin = !("play" in def);
  for (let i = 0; i < 6; i++) {
    const move = sprite(def, x, y, SCALE);
    const vx = rand(-90, 90);
    const peak = rand(70, 120);
    const fall = rand(40, 90);
    const turn = spin ? rand(-240, 240) : 0;
    // 포물선을 몇 점으로 나눠 그린다: 앞 절반은 올라가고 뒤는 떨어진다.
    const steps = 8;
    const keyframes: Keyframe[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const h = 4 * peak * t * (1 - t) - fall * t * t;
      keyframes.push({
        transform: `translate(${vx * t}px, ${-h}px) rotate(${turn * t}deg) scale(${s === 0 ? 0.5 : 1})`,
        opacity: t > 0.75 ? (1 - t) * 4 : 1,
        offset: t,
      });
    }
    move(keyframes, { duration: rand(850, 1050), delay: i * 35, easing: "linear" });
  }
}

/** 하나가 크게 뿅 퍼졌다 사라진다 (뭉게 연기) */
function pop(def: TodoParticleDef, x: number, y: number) {
  const move = sprite(def, x, y, POP_SCALE);
  move(
    [
      { transform: "scale(0.8)", opacity: 1 },
      { transform: "scale(1.15)", opacity: 1, offset: 0.7 },
      { transform: "scale(1.2)", opacity: 0 },
    ],
    { duration: 640, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)" },
  );
}

const MOTIONS = { rise, burst, fountain, pop } as const;

/**
 * 화면 좌표 (x, y) 에서 파티클을 튀긴다. 클릭 핸들러에서 부른다.
 * 움직임 줄이기를 켠 기기에서는 띄우지 않는다. preview 는 편집 화면의 미리보기라 그래도 보여 준다.
 */
export function burstParticles(kind: TodoParticle, x: number, y: number, { preview = false } = {}) {
  if (typeof window === "undefined" || !("animate" in Element.prototype)) return;
  if (!preview && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const def = pick(kind);
  if (def) MOTIONS[def.motion](def, x, y);
}

/** 키보드로 누른 경우처럼 포인터 좌표가 없으면 요소 위쪽 가운데에서 튀긴다. */
export function pointOf(e: { clientX: number; clientY: number; detail: number; currentTarget: Element }) {
  if (e.detail > 0 && (e.clientX || e.clientY)) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height * 0.3 };
}
