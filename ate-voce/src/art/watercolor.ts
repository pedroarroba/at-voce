/**
 * Ferramentas de pintura em aquarela para SVG.
 * Usadas tanto no app (camadas inline) quanto no script de ícones (Node + sharp),
 * por isso este arquivo não depende do DOM.
 */

export type Layer = { defs: string; body: string };

/** Gerador pseudoaleatório determinístico: a mesma flor é pintada sempre igual. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const r2 = (n: number) => Math.round(n * 100) / 100;

export type WatercolorOptions = {
  /** Intensidade do deslocamento das bordas (pigmento escorrendo). */
  warp?: number;
  warpFreq?: number;
  /** Escurecimento típico da borda quando a tinta seca. */
  edge?: number;
  edgeWidth?: number;
  /** Granulação do papel. */
  grain?: number;
  /** Halo de pigmento que sangra para fora da forma. */
  bleed?: number;
  seed?: number;
  /** Serrilhado fino (folhas). */
  tooth?: number;
};

/**
 * Filtro de aquarela: bordas irregulares, halo de pigmento, borda mais escura
 * e granulação de papel. Aplicado a camadas estáticas que depois só recebem
 * transformações compostas pela GPU — o filtro é rasterizado uma vez.
 */
export function watercolorFilter(id: string, o: WatercolorOptions = {}) {
  const {
    warp = 8,
    warpFreq = 0.022,
    edge = 0.78,
    edgeWidth = 1.4,
    grain = 0.85,
    bleed = 0.35,
    seed = 3,
    tooth = 0,
  } = o;
  const toothStep = tooth
    ? `<feTurbulence type="turbulence" baseFrequency="0.22" numOctaves="1" seed="${seed + 5}" result="tn"/>
       <feDisplacementMap in="d0" in2="tn" scale="${tooth}" xChannelSelector="R" yChannelSelector="B" result="d"/>`
    : `<feOffset in="d0" dx="0" dy="0" result="d"/>`;
  return `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="${warpFreq}" numOctaves="3" seed="${seed}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${warp}" xChannelSelector="R" yChannelSelector="G" result="d0"/>
    ${toothStep}
    <feGaussianBlur in="d" stdDeviation="2.4" result="bl"/>
    <feColorMatrix in="bl" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${bleed} 0" result="bleed"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="${seed + 11}" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -${grain} ${r2(0.62 + grain * 0.62)}" result="ga"/>
    <feComposite in="d" in2="ga" operator="in" result="grained"/>
    <feMorphology in="d" operator="erode" radius="${edgeWidth}" result="er"/>
    <feComposite in="d" in2="er" operator="out" result="ring"/>
    <feColorMatrix in="ring" type="matrix" values="${edge} 0 0 0 0  0 ${r2(edge * 0.92)} 0 0 0  0 0 ${r2(edge * 0.82)} 0 0  0 0 0 0.55 0" result="edge"/>
    <feMerge><feMergeNode in="bleed"/><feMergeNode in="grained"/><feMergeNode in="edge"/></feMerge>
  </filter>`;
}

/**
 * Filtro para lavagens de fundo (céu, nuvens): bordas largas e macias,
 * leve anel de pigmento seco e textura de papel — sem contorno duro.
 */
export function washFilter(id: string, seed = 21, warp = 30, freq = 0.007) {
  return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${warp}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feGaussianBlur in="d" stdDeviation="3.2" result="s"/>
    <feMorphology in="s" operator="erode" radius="2.5" result="er"/>
    <feComposite in="s" in2="er" operator="out" result="ring"/>
    <feGaussianBlur in="ring" stdDeviation="0.8" result="ring2"/>
    <feColorMatrix in="ring2" type="matrix" values="0.9 0 0 0 0  0 0.92 0 0 0  0 0 0.95 0 0  0 0 0 0.35 0" result="edge"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="${seed + 3}" result="m"/>
    <feColorMatrix in="m" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 1.35" result="ma"/>
    <feComposite in="s" in2="ma" operator="in" result="mottled"/>
    <feMerge><feMergeNode in="mottled"/><feMergeNode in="edge"/></feMerge>
  </filter>`;
}

/** Contorno orgânico fechado (curva Catmull-Rom) em volta de uma elipse. */
export function blobPath(cx: number, cy: number, rx: number, ry: number, seed: number, jitter = 0.22, points = 14) {
  const rand = rng(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const k = 1 - jitter / 2 + rand() * jitter;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return closedCurve(pts);
}

/**
 * Retângulo de cantos arredondados “pintado à mão”: contorno levemente irregular,
 * como uma forma recortada a pincel. `wobble` é o desvio máximo em unidades do SVG.
 */
export function organicRect(x: number, y: number, w: number, h: number, r: number, seed: number, wobble = 1.2) {
  const rand = rng(seed);
  const pts: [number, number][] = [];
  const rr = Math.min(r, w / 2, h / 2);
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= 3; i++) {
      const a = a0 + (i / 3) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  };
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26));
    for (let i = 1; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  };
  corner(x + w - rr, y + rr, -Math.PI / 2);
  edge(x + w, y + rr, x + w, y + h - rr);
  corner(x + w - rr, y + h - rr, 0);
  edge(x + w - rr, y + h, x + rr, y + h);
  corner(x + rr, y + h - rr, Math.PI / 2);
  edge(x, y + h - rr, x, y + rr);
  corner(x + rr, y + rr, Math.PI);
  edge(x + rr, y, x + w - rr, y);
  // remove pontos repetidos nas emendas dos cantos e treme levemente o contorno
  const clean = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.5);
  return closedCurve(clean.map(([px, py]) => [px + (rand() - 0.5) * wobble * 2, py + (rand() - 0.5) * wobble * 2]));
}

/** Curva fechada suave (Catmull-Rom) passando pelos pontos. */
export function closedCurve(pts: [number, number][]) {
  const points = pts.length;
  let d = `M${r2(pts[0][0])},${r2(pts[0][1])}`;
  for (let i = 0; i < points; i++) {
    const p0 = pts[(i - 1 + points) % points];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % points];
    const p3 = pts[(i + 2) % points];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${r2(c1x)},${r2(c1y)} ${r2(c2x)},${r2(c2y)} ${r2(p2[0])},${r2(p2[1])}`;
  }
  return d + "Z";
}

export function svg(viewBox: string, layer: Layer, attrs = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ${attrs}><defs>${layer.defs}</defs>${layer.body}</svg>`;
}
