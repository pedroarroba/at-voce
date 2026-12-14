/**
 * Sons físicos discretos, sintetizados na hora (sem arquivos de áudio):
 * obturador, roletes da câmera, papel deslizando e papel pousando na madeira.
 * Só tocam depois de um toque da pessoa e quando o som está ligado. Sem música.
 */
import { useSyncExternalStore } from "react";

const STORE = "ate-voce:som";
let enabled = (() => {
  try {
    return localStorage.getItem(STORE) !== "0";
  } catch {
    return true;
  }
})();
const listeners = new Set<() => void>();

export const useSoundOn = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => enabled,
  );

export function setSoundOn(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(STORE, on ? "1" : "0");
  } catch {
    /* preferência só nesta visita */
  }
  if (!on) ctx?.suspend();
  listeners.forEach((l) => l());
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio() {
  if (!enabled) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

type NoiseOpts = { at?: number; dur: number; type: BiquadFilterType; freq: number; q?: number; gain: number; attack?: number };

function noise(c: AudioContext, o: NoiseOpts) {
  const t = c.currentTime + (o.at ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter();
  f.type = o.type;
  f.frequency.value = o.freq;
  f.Q.value = o.q ?? 0.8;
  const g = c.createGain();
  const attack = o.attack ?? 0.002;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t, Math.random() * 0.5, o.dur + 0.05);
}

let lastLand = 0;

export const sfx = {
  /** Botão amarelo afundando. */
  press() {
    const c = audio();
    if (!c) return;
    noise(c, { dur: 0.03, type: "bandpass", freq: 2400, q: 2, gain: 0.08 });
  },
  /** Pequeno ajuste de foco: motorzinho curto. */
  focus() {
    const c = audio();
    if (!c) return;
    noise(c, { dur: 0.18, type: "bandpass", freq: 900, q: 6, gain: 0.025, attack: 0.04 });
  },
  /** Obturador vintage: espelho subindo, cortina e o “tchac” final. */
  shutter() {
    const c = audio();
    if (!c) return;
    noise(c, { dur: 0.045, type: "highpass", freq: 3000, gain: 0.22 });
    noise(c, { dur: 0.09, type: "lowpass", freq: 420, gain: 0.3 });
    noise(c, { at: 0.07, dur: 0.05, type: "bandpass", freq: 2600, q: 1.4, gain: 0.16 });
    noise(c, { at: 0.075, dur: 0.08, type: "lowpass", freq: 300, gain: 0.18 });
  },
  /** Roletes puxando o filme para fora. */
  rollers(seconds = 0.9) {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(62, t);
    osc.frequency.linearRampToValueAtTime(74, t + seconds);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 260;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
    g.gain.setValueAtTime(0.05, t + seconds - 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(lp).connect(g).connect(master!);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
    for (let at = 0; at < seconds; at += 0.034 + Math.random() * 0.012) {
      noise(c, { at, dur: 0.012, type: "highpass", freq: 3800, gain: 0.03 + Math.random() * 0.02 });
    }
  },
  /** Papel deslizando na madeira. `amount` vai de 0 a 1. */
  slide(amount: number) {
    const c = audio();
    if (!c || amount < 0.05) return;
    const a = Math.min(1, amount);
    noise(c, { dur: 0.12 + a * 0.25, type: "bandpass", freq: 2800 + Math.random() * 900, q: 0.7, gain: 0.02 + a * 0.05, attack: 0.03 });
  },
  /** Papel pousando na mesa. */
  land(amount: number) {
    const c = audio();
    if (!c) return;
    const now = performance.now();
    if (now - lastLand < 35) return;
    lastLand = now;
    const a = Math.min(1, Math.max(0.15, amount));
    noise(c, { dur: 0.07, type: "lowpass", freq: 520 + a * 300, gain: 0.08 + a * 0.12 });
    noise(c, { dur: 0.03, type: "highpass", freq: 3600, gain: 0.025 + a * 0.04 });
  },
  /** Pegar o papel com os dedos. */
  pick() {
    const c = audio();
    if (!c) return;
    noise(c, { dur: 0.06, type: "bandpass", freq: 2200, q: 1.2, gain: 0.035 });
  },
};
