import { TODO_SOUNDS, type TodoSound } from "./types";

/**
 * 로그·갤러리 목록의 항목을 열 때의 짧은 효과음. 소리: Mixkit "Single book paging" (Mixkit Sound Effects Free License, 출처 표기 불필요).
 * 원본(2.6초)은 길어서 앞부분만 틀고 끝을 부드럽게 줄인다. 같은 소리를 빠르게 겹쳐 눌러도 끊기지 않게 Web Audio 로 재생한다.
 */
const SRC = "/sfx/page-flip.mp3";
const STORAGE_KEY = "rp:sound";
const PLAY_SECONDS = 1.1;
const FADE_SECONDS = 0.35;
const VOLUME = 0.25;

let ctx: AudioContext | null = null;
let buffer: Promise<AudioBuffer | null> | null = null;

function load(ac: AudioContext) {
  buffer ??= fetch(SRC)
    .then((r) => r.arrayBuffer())
    .then((data) => ac.decodeAudioData(data))
    .catch(() => {
      buffer = null; // 실패하면 다음에 다시 받는다
      return null;
    });
  return buffer;
}

// ---------- 켜기/끄기 (이 브라우저에만 저장, 기본은 켜짐) ----------

const listeners = new Set<() => void>();

export function isSoundOn() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, "off");
  } catch {}
  listeners.forEach((l) => l());
}

/** useSyncExternalStore 용. 다른 탭에서 바꿔도 따라간다. */
export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 오디오는 사용자 동작 안에서만 시작할 수 있으므로 클릭 핸들러에서 부른다. */
export async function playPageFlip() {
  if (typeof window === "undefined" || !("AudioContext" in window) || !isSoundOn()) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const buf = await load(ctx);
  if (!buf) return;

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  const end = Math.min(PLAY_SECONDS, buf.duration);
  gain.gain.setValueAtTime(VOLUME, t);
  gain.gain.setValueAtTime(VOLUME, t + end - FADE_SECONDS);
  gain.gain.linearRampToValueAtTime(0, t + end);
  src.connect(gain).connect(ctx.destination);
  src.start(t, 0, end);
}

// ---------- 투두 캐릭터를 누를 때의 소리 ----------
// 고를 수 있는 소리와 출처는 lib/types.ts TODO_SOUNDS. 켜기/끄기는 위의 효과음 설정을 같이 쓴다.
// 파일마다 녹음 크기가 달라서, 가장 큰 순간이 이 값이 되도록 맞춰 튼다.
const POP_PEAK = 0.24;
type Pop = { buf: AudioBuffer; gain: number };
const pops = new Map<string, Promise<Pop | null>>();
let lastPop = -1;

function loadPop(ac: AudioContext, src: string) {
  let p = pops.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => r.arrayBuffer())
      .then((data) => ac.decodeAudioData(data))
      .then((buf) => {
        let peak = 0;
        for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
        return { buf, gain: peak > 0 ? Math.min(2, POP_PEAK / peak) : 1 };
      })
      .catch(() => {
        pops.delete(src); // 실패하면 다음에 다시 받는다
        return null;
      });
    pops.set(src, p);
  }
  return p;
}

/**
 * 캐릭터 소리를 높이를 살짝 바꿔 튼다. "random" 이면 직전과 다른 하나를 고른다. 클릭 핸들러에서 부른다.
 * preview 는 편집 화면의 미리듣기: 효과음을 꺼 두었어도 들려준다.
 */
export async function playPop(sound: TodoSound, { preview = false } = {}) {
  if (sound === "none" || typeof window === "undefined" || !("AudioContext" in window) || (!preview && !isSoundOn())) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  let i = TODO_SOUNDS.findIndex((s) => s.key === sound);
  if (i < 0) {
    i = Math.floor(Math.random() * TODO_SOUNDS.length);
    if (i === lastPop) i = (i + 1) % TODO_SOUNDS.length;
  }
  lastPop = i;
  const pop = await loadPop(ctx, TODO_SOUNDS[i].src);
  if (!pop) return;

  const src = ctx.createBufferSource();
  src.buffer = pop.buf;
  src.playbackRate.value = preview ? 1 : 0.94 + Math.random() * 0.12;
  const gain = ctx.createGain();
  gain.gain.value = pop.gain;
  src.connect(gain).connect(ctx.destination);
  src.start();
}

// ---------- 캘린더 도장 '꿍' ----------
// 파일 없이 Web Audio 로 만든다: 낮게 떨어지는 사인파(꿍) + 짧은 잡음(종이에 닿는 소리) + 뒤따르는 작은 '뽁'.
// 켜기/끄기는 위의 효과음 설정을 같이 쓴다.

let noise: AudioBuffer | null = null;

function noiseBuffer(ac: AudioContext) {
  if (noise) return noise;
  noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.08), ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  return noise;
}

/** 도장이 '꿍' 찍히는 소리. big 이면 더 묵직하게(할 일 100% 도장). 클릭 핸들러나 모션 시작에 맞춰 부른다. */
export async function playStamp({ big = false } = {}) {
  if (typeof window === "undefined" || !("AudioContext" in window) || !isSoundOn()) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const ac = ctx;
  const t = ac.currentTime + 0.01;
  const out = ac.createGain();
  out.gain.value = big ? 0.55 : 0.42;
  out.connect(ac.destination);

  // 꿍: 높은 곳에서 낮게 뚝 떨어지는 사인파
  const thump = ac.createOscillator();
  thump.type = "sine";
  thump.frequency.setValueAtTime(big ? 150 : 190, t);
  thump.frequency.exponentialRampToValueAtTime(big ? 42 : 60, t + 0.16);
  const thumpGain = ac.createGain();
  thumpGain.gain.setValueAtTime(0.0001, t);
  thumpGain.gain.exponentialRampToValueAtTime(1, t + 0.008);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 0.32 : 0.24));
  thump.connect(thumpGain).connect(out);
  thump.start(t);
  thump.stop(t + 0.4);

  // 탁: 고무가 종이에 닿는 짧은 잡음
  const hit = ac.createBufferSource();
  hit.buffer = noiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  const hitGain = ac.createGain();
  hitGain.gain.setValueAtTime(0.5, t);
  hitGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  hit.connect(filter).connect(hitGain).connect(out);
  hit.start(t);

  // 뽁: 도장을 떼며 나는 작고 귀여운 소리 (쫀득하게 튕겨 오르는 모션과 맞춘다)
  const pop = ac.createOscillator();
  pop.type = "triangle";
  const p = t + (big ? 0.2 : 0.16);
  pop.frequency.setValueAtTime(520, p);
  pop.frequency.exponentialRampToValueAtTime(980, p + 0.06);
  const popGain = ac.createGain();
  popGain.gain.setValueAtTime(0.0001, p);
  popGain.gain.exponentialRampToValueAtTime(0.18, p + 0.01);
  popGain.gain.exponentialRampToValueAtTime(0.0001, p + 0.09);
  pop.connect(popGain).connect(out);
  pop.start(p);
  pop.stop(p + 0.12);
}

/** 챌린지 달성 팝업의 작은 팡파르 (도-미-솔-도) */
export async function playFanfare() {
  if (typeof window === "undefined" || !("AudioContext" in window) || !isSoundOn()) return;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const ac = ctx;
  const t = ac.currentTime + 0.02;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const o = ac.createOscillator();
    o.type = "square";
    o.frequency.value = f;
    const g = ac.createGain();
    const s = t + i * 0.1;
    const len = i === 3 ? 0.42 : 0.1;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.06, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + len);
    o.connect(g).connect(ac.destination);
    o.start(s);
    o.stop(s + len + 0.02);
  });
}
