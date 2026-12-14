/**
 * Pétalas soltas desenhadas num canvas leve, com gravidade, resistência do ar,
 * balanço lateral e giro. O laço só roda enquanto existe pétala no ar.
 */
import { looseSvg } from "../art/sunflower.ts";

type Petal = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  flip: number;
  vflip: number;
  age: number;
  life: number;
  size: number;
  sway: number;
  phase: number;
  img: HTMLImageElement;
  gravity: number;
};

const MAX = 26;
const petals: Petal[] = [];
const images: HTMLImageElement[] = [];
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let raf = 0;
let last = 0;
let dpr = 1;
let wind = 0;

function ensureImages() {
  if (images.length) return;
  for (let i = 0; i < 3; i++) {
    const img = new Image();
    img.decoding = "async";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(looseSvg(i + 3));
    images.push(img);
  }
}

function resize() {
  if (!canvas) return;
  dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}

export function attachCanvas(el: HTMLCanvasElement | null) {
  canvas = el;
  ctx = el?.getContext("2d") ?? null;
  if (el) {
    ensureImages();
    resize();
    addEventListener("resize", resize);
  } else {
    removeEventListener("resize", resize);
    cancelAnimationFrame(raf);
    raf = 0;
  }
}

function spawn(p: Partial<Petal> & { x: number; y: number }) {
  if (petals.length >= MAX) petals.shift();
  petals.push({
    vx: 0,
    vy: 0,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 2.4,
    flip: Math.random() * Math.PI,
    vflip: 1.5 + Math.random() * 2.5,
    age: 0,
    life: 4.2 + Math.random() * 1.6,
    size: 22 + Math.random() * 12,
    sway: 26 + Math.random() * 26,
    phase: Math.random() * Math.PI * 2,
    img: images[Math.floor(Math.random() * images.length)],
    gravity: 150,
    ...p,
  });
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

/** Pétalas que se soltam no toque. `dir` é a direção do toque (-1 … 1). */
export function burst(points: { x: number; y: number }[], dir: number) {
  for (const pt of points) {
    spawn({
      x: pt.x,
      y: pt.y,
      vx: dir * (40 + Math.random() * 50) + (Math.random() - 0.5) * 30,
      vy: -30 - Math.random() * 40,
    });
  }
}

let driftTimer: ReturnType<typeof setInterval> | undefined;
/** Pétalas douradas atravessando a tela (reencontro). */
export function drift(seconds: number, every = 380) {
  clearInterval(driftTimer);
  wind = 1;
  const end = performance.now() + seconds * 1000;
  driftTimer = setInterval(() => {
    if (performance.now() > end || document.visibilityState === "hidden") {
      clearInterval(driftTimer);
      wind = 0;
      return;
    }
    spawn({
      x: -30,
      y: Math.random() * innerHeight * 0.75,
      vx: 60 + Math.random() * 60,
      vy: -10 + Math.random() * 20,
      gravity: 40,
      life: 9 + Math.random() * 4,
      size: 16 + Math.random() * 12,
    });
  }, every);
}

function frame(t: number) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!ctx || !canvas) {
    raf = 0;
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = petals.length - 1; i >= 0; i--) {
    const p = petals[i];
    p.age += dt;
    // gravidade + arrasto do ar (velocidade terminal baixa, como pétala de verdade)
    p.vy += p.gravity * dt;
    const drag = 1.9;
    p.vx -= (p.vx - wind * 70) * drag * dt * (wind ? 0.35 : 1);
    p.vy -= p.vy * drag * dt;
    const sway = Math.sin(p.age * 2.1 + p.phase) * p.sway;
    p.x += (p.vx + sway) * dt;
    p.y += p.vy * dt;
    p.rot += (p.vr + Math.cos(p.age * 1.7 + p.phase) * 0.6) * dt;
    p.flip += p.vflip * dt;
    const fadeIn = Math.min(1, p.age / 0.2);
    const fadeOut = Math.min(1, Math.max(0, (p.life - p.age) / 1.4));
    const alpha = fadeIn * fadeOut;
    if (alpha <= 0 || p.y > innerHeight + 60 || p.x > innerWidth + 60) {
      petals.splice(i, 1);
      continue;
    }
    if (!p.img.complete) continue;
    ctx.save();
    ctx.globalAlpha = alpha * 0.95;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(0.35 + Math.abs(Math.cos(p.flip)) * 0.65, 1);
    const w = p.size * 0.6;
    const h = p.size;
    ctx.drawImage(p.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  raf = petals.length ? requestAnimationFrame(frame) : 0;
  if (!raf) ctx.clearRect(0, 0, canvas.width, canvas.height);
}
