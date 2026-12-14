import { useSyncExternalStore } from "react";
/**
 * Luz do dia: a paleta acompanha a hora local de quem está olhando.
 * Manhã → tarde → pôr do sol se misturam continuamente (todas claras, a tinta
 * azul-escura sempre legível). A noite é um modo próprio, com transição lenta.
 * Para testes: ?hora=21.5
 */
export type Palette = {
  paper: string;
  paperDeep: string;
  sky1: string;
  sky2: string;
  cloud: string;
  warm: string;
  ink: string;
  ink2: string;
  accent: string;
  night: number;
  warmth: number;
};

const morning: Palette = {
  paper: "#FFFEFA",
  paperDeep: "#F6FAFC",
  sky1: "#A8D5F2",
  sky2: "#EAF5FC",
  cloud: "#FFFFFF",
  warm: "#FFF0B8",
  ink: "#17365D",
  ink2: "#285B91",
  accent: "#285B91",
  night: 0,
  warmth: 0.55,
};

const afternoon: Palette = {
  paper: "#FFFFFE",
  paperDeep: "#F4F9FD",
  sky1: "#96CBEF",
  sky2: "#EAF5FC",
  cloud: "#FFFFFF",
  warm: "#FFF4CC",
  ink: "#17365D",
  ink2: "#285B91",
  accent: "#285B91",
  night: 0,
  warmth: 0.3,
};

const sunset: Palette = {
  paper: "#FFF8E6",
  paperDeep: "#FFF0C9",
  sky1: "#B3CBDE",
  sky2: "#E4EDF2",
  cloud: "#FFF6DC",
  warm: "#F6C445",
  ink: "#17365D",
  ink2: "#285B91",
  accent: "#285B91",
  night: 0,
  warmth: 0.6,
};

const night: Palette = {
  paper: "#132C4C",
  paperDeep: "#17365D",
  sky1: "#285B91",
  sky2: "#1D426F",
  cloud: "#2A5584",
  warm: "#F6C445",
  ink: "#FFFEFA",
  ink2: "#CFE6F7",
  accent: "#F6C445",
  night: 1,
  warmth: 0.18,
};

const dayStops: [number, Palette][] = [
  [5.5, morning],
  [10.5, morning],
  [12.5, afternoon],
  [16, afternoon],
  [17.75, sunset],
  [20, sunset],
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mixHex = (a: string, b: string, t: number) => {
  const A = hex(a);
  const B = hex(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};
const ease = (t: number) => t * t * (3 - 2 * t);

function mix(a: Palette, b: Palette, t: number): Palette {
  const e = ease(t);
  const out = {} as Record<string, string | number>;
  for (const key of Object.keys(a) as (keyof Palette)[]) {
    const va = a[key];
    const vb = b[key];
    out[key] = typeof va === "number" ? va + ((vb as number) - va) * e : mixHex(va, vb as string, e);
  }
  return out as Palette;
}

export function isNightHour(h: number) {
  return h >= 20 || h < 5.5;
}

export function paletteAt(h: number): Palette {
  if (isNightHour(h)) return night;
  for (let i = 0; i < dayStops.length - 1; i++) {
    const [h0, p0] = dayStops[i];
    const [h1, p1] = dayStops[i + 1];
    if (h >= h0 && h <= h1) return mix(p0, p1, (h - h0) / (h1 - h0));
  }
  return morning;
}

function currentHour() {
  const forced = Number(new URLSearchParams(location.search).get("hora"));
  if (!Number.isNaN(forced) && new URLSearchParams(location.search).has("hora")) return ((forced % 24) + 24) % 24;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

const cssName = (k: string) => "--" + k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

/**
 * Paleta “lenta” para as artes pintadas em bitmap: só muda a cada meia hora
 * (ou ao virar noite), porque repintar aquarela custa caro.
 */
let artPalette: Palette | null = null;
let artKey = "";
const artListeners = new Set<() => void>();
const bucket = (h: number) => (isNightHour(h) ? "noite" : `dia-${Math.floor(h * 2)}`);

export function useArtPalette(): Palette {
  return useSyncExternalStore(
    (fn) => {
      artListeners.add(fn);
      return () => artListeners.delete(fn);
    },
    () => artPalette ?? (artPalette = paletteAt(currentHour())),
  );
}

export function applyTheme() {
  const h = currentHour();
  const p = paletteAt(h);
  const key = bucket(h);
  if (key !== artKey) {
    const first = !artKey;
    artKey = key;
    artPalette = p;
    if (!first) artListeners.forEach((fn) => fn());
  }
  const root = document.documentElement;
  for (const [k, v] of Object.entries(p)) root.style.setProperty(cssName(k), String(v));
  root.dataset.period = p.night > 0.5 ? "noite" : "dia";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.paper);
}

export function startTheme() {
  applyTheme();
  const id = setInterval(applyTheme, 60_000);
  const onVis = () => document.visibilityState === "visible" && applyTheme();
  document.addEventListener("visibilitychange", onVis);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", onVis);
  };
}
