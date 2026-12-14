/**
 * Geometria da mesa: tamanho do tampo (pode ser maior que a tela, com arraste
 * para explorar), molduras, posição da câmera e dos enfeites, alvos para
 * espalhar e a arrumação organizada.
 */
import { frameFor, tableBase, type Frame } from "./frame.ts";
import type { Pose, Saved } from "./PhotoPhysicsEngine.ts";

export type Decor = { kind: "sunflower" | "envelope" | "scrapBlue" | "scrapYellow" | "leaf" | "petal"; x: number; y: number; w: number; rot: number; seed: number };

export type Layout = {
  vw: number;
  vh: number;
  W: number;
  H: number;
  base: number;
  frames: Frame[];
  header: number;
  footer: number;
  camera: { x: number; y: number; w: number; h: number; rot: number };
  decor: Decor[];
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
};

const avg = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);

export function computeLayout(vw: number, vh: number, photos: { w: number; h: number }[]): Layout {
  const base = tableBase(vw, vh);
  const frames = photos.map((p) => frameFor(p.w, p.h, base));
  const n = Math.max(1, frames.length);
  const short = vh < 560;
  const header = short ? 62 : 108;
  const footer = short ? 70 : 96;
  const cellW = avg(frames.map((f) => f.w)) * 0.9;
  const cellH = avg(frames.map((f) => f.h)) * 0.84;
  let W: number;
  let H: number;
  let cols: number;
  let rows: number;
  if (vh >= vw) {
    W = vw;
    cols = Math.max(1, Math.floor((W - 12) / cellW));
    rows = Math.ceil(n / cols);
    H = Math.max(vh, header + rows * cellH + footer + 24, header + organizedHeight(frames, W, cols) + footer + 16);
  } else {
    H = vh;
    rows = Math.max(1, Math.floor((H - header - footer) / cellH + 0.6));
    cols = Math.ceil(n / rows);
    W = Math.max(vw, cols * cellW + 56);
  }
  W = Math.round(W);
  H = Math.round(H);

  const camW = Math.round(Math.min(170, Math.max(108, base * 0.62)));
  const camH = Math.round((camW * 220) / 260);
  const camera = { x: camW * 0.3, y: header + camH * 0.55 + 8, w: camW, h: camH, rot: 13 };

  // enfeites nas bordas, sem disputar com as fotos
  const viewH = Math.min(vh, H);
  const decor: Decor[] = [
    { kind: "envelope", x: W - 34, y: viewH * 0.58, w: Math.min(190, base * 0.8), rot: -13, seed: 1 },
    { kind: "sunflower", x: 26, y: H - 40, w: Math.min(250, base * 1.05), rot: 14, seed: 2 },
    { kind: "leaf", x: 150, y: H - 12, w: Math.min(170, base * 0.7), rot: -38, seed: 9 },
    { kind: "leaf", x: W - 26, y: 22, w: Math.min(150, base * 0.6), rot: 152, seed: 21 },
    { kind: "scrapBlue", x: W * 0.66, y: 12, w: Math.min(140, base * 0.6), rot: -5, seed: 4 },
    { kind: "scrapYellow", x: W * 0.36, y: H - 8, w: Math.min(130, base * 0.55), rot: 7, seed: 6 },
  ];
  if (H > vh * 1.4) {
    decor.push({ kind: "scrapYellow", x: W - 10, y: H * 0.5, w: Math.min(120, base * 0.5), rot: 84, seed: 8 });
    decor.push({ kind: "envelope", x: 10, y: H * 0.72, w: Math.min(160, base * 0.7), rot: 9, seed: 3 });
  }
  if (W > vw * 1.4) {
    decor.push({ kind: "sunflower", x: W - 30, y: 34, w: Math.min(200, base * 0.85), rot: -160, seed: 5 });
  }
  const petalSpots = [
    [0.18, 0.06],
    [0.9, 0.3],
    [0.06, 0.55],
    [0.82, 0.94],
    [0.5, 0.985],
  ];
  petalSpots.forEach(([fx, fy], i) => decor.push({ kind: "petal", x: W * fx, y: H * fy, w: 26, rot: i * 67 - 40, seed: i }));

  return { vw, vh, W, H, base, frames, header, footer, camera, decor, cols, rows, cellW, cellH };
}

/**
 * Fileiras da arrumação organizada: enche cada fileira até a largura da mesa
 * (no celular, uma foto deitada pode ocupar a fileira sozinha).
 */
function packRows(frames: Frame[], W: number, maxCols: number) {
  const rows: number[][] = [];
  let row: number[] = [];
  let used = 0;
  frames.forEach((f, i) => {
    const w = f.w * 0.92 + 6;
    if (row.length && (used + w > W - 12 || row.length >= maxCols)) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(i);
    used += w;
  });
  if (row.length) rows.push(row);
  return rows;
}
const rowHeight = (frames: Frame[], row: number[]) => Math.max(...row.map((i) => frames[i].h)) * 0.88 + 8;
function organizedHeight(frames: Frame[], W: number, maxCols: number) {
  return packRows(frames, W, maxCols).reduce((s, r) => s + rowHeight(frames, r), 0);
}
/** Ponto da fenda da câmera na mesa (de onde as fotos saem). */
export function cameraSlot(l: Layout) {
  const r = (l.camera.rot * Math.PI) / 180;
  const ox = 0;
  const oy = -l.camera.h * 0.27;
  return { x: l.camera.x + ox * Math.cos(r) - oy * Math.sin(r), y: l.camera.y + ox * Math.sin(r) + oy * Math.cos(r) };
}

function bounds(l: Layout) {
  const m = avg(l.frames.map((f) => f.w)) * 0.34;
  return { x0: m, x1: l.W - m, y0: l.header + m * 0.55, y1: l.H - l.footer - m * 0.3 };
}

/** Alvos para espalhar: amostragem “melhor candidato” (sem simetria, sem amontoar). */
export function scatterTargets(l: Layout, ids: string[], keep: Record<string, Pose> = {}, firstNear?: { x: number; y: number }): Pose[] {
  const b = bounds(l);
  const taken: { x: number; y: number }[] = Object.values(keep).map((p) => ({ x: p.x, y: p.y }));
  taken.push({ x: l.camera.x, y: l.camera.y }, { x: l.camera.x + l.camera.w * 0.4, y: l.camera.y });
  const rnd = (a: number, z: number) => a + Math.random() * (z - a);
  const out: Pose[] = [];
  ids.forEach((id, i) => {
    if (keep[id]) {
      // arrumação salva noutro tamanho de tela: continua no lugar, mas sempre alcançável
      const k = keep[id];
      out.push({ ...k, x: Math.min(b.x1, Math.max(b.x0, k.x)), y: Math.min(b.y1, Math.max(b.y0, k.y)) });
      return;
    }
    let best = { x: rnd(b.x0, b.x1), y: rnd(b.y0, b.y1) };
    if (i === 0 && firstNear) {
      best = { x: Math.min(b.x1, Math.max(b.x0, firstNear.x + rnd(-20, 20))), y: Math.min(b.y1, Math.max(b.y0, firstNear.y + rnd(-20, 20))) };
    } else {
      let bestD = -1;
      for (let c = 0; c < 16; c++) {
        const p = { x: rnd(b.x0, b.x1), y: rnd(b.y0, b.y1) };
        const d = taken.reduce((m, q) => Math.min(m, Math.hypot((p.x - q.x) * 0.9, p.y - q.y)), Infinity);
        if (d > bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    taken.push(best);
    const tilt = (Math.random() * 2 - 1) * 22;
    out.push({ x: best.x, y: best.y, a: Math.abs(tilt) < 3 ? tilt + Math.sign(tilt || 1) * 4 : tilt, s: 1 });
  });
  return out;
}

/** Arrumação organizada: grade levemente irregular, fácil de percorrer. */
export function organizedTargets(l: Layout, count: number): Pose[] {
  const portrait = l.vh >= l.vw;
  const frames = l.frames.slice(0, count);
  const rows = packRows(frames, l.W, portrait ? l.cols : Math.ceil(count / l.rows));
  const heights = rows.map((r) => rowHeight(frames, r));
  const total = heights.reduce((s, h) => s + h, 0);
  const usableH = l.H - l.header - l.footer;
  const k = Math.min(1, usableH / total);
  let y = l.header + Math.max(4, (usableH - total * k) / 2);
  const out: Pose[] = new Array(count);
  rows.forEach((row, r) => {
    const widths = row.map((i) => frames[i].w * 0.92 + 6);
    const rowW = widths.reduce((s, w) => s + w, 0);
    const squeeze = Math.min(1, (l.W - 12) / rowW);
    let x = (l.W - rowW * squeeze) / 2;
    row.forEach((i, c) => {
      const w = widths[c] * squeeze;
      out[i] = { x: x + w / 2 + (Math.random() - 0.5) * 4, y: y + (heights[r] * k) / 2 + (Math.random() - 0.5) * 4, a: (Math.random() - 0.5) * 4, s: 1 };
      x += w;
    });
    y += heights[r] * k;
  });
  return out;
}
const STORE = "ate-voce:mesa";

export function loadArrangement(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "null");
    return raw?.v === 1 && raw.poses ? raw.poses : {};
  } catch {
    return {};
  }
}

export function saveArrangement(poses: Saved) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ v: 1, poses }));
  } catch {
    /* sem armazenamento */
  }
}
