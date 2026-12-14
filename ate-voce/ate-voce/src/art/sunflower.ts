/**
 * O girassol, pintado em camadas independentes:
 *   back   → brácteas verdes + pétalas de trás (tons de mel, na sombra)
 *   front  → pétalas da frente (amarelo-girassol, luz de manhã)
 *   center → miolo com florículos em filotaxia (proporção áurea)
 *   leaf   → folhas com nervuras
 * Cada camada é um SVG de 400×400 com o centro da flor em (200, 200).
 */
import { type Layer, rng, r2, watercolorFilter, washFilter, blobPath } from "./watercolor.ts";

const DEG = Math.PI / 180;

/** Pétala apontando para cima: base em (0,0), ponta em (bend+tip, -L). */
function petalPath(L: number, wl: number, wr: number, bend: number, tip: number) {
  return [
    `M-3,0`,
    `C${r2(-wl * 0.8)},${r2(-L * 0.08)} ${r2(-wl * 1.1)},${r2(-L * 0.42)} ${r2(-wl * 0.72 + bend * 0.5)},${r2(-L * 0.76)}`,
    `Q${r2(-wl * 0.3 + bend - 1)},${r2(-L * 0.96)} ${r2(bend + tip)},${r2(-L)}`,
    `Q${r2(wr * 0.32 + bend + 1)},${r2(-L * 0.95)} ${r2(wr * 0.74 + bend * 0.5)},${r2(-L * 0.74)}`,
    `C${r2(wr * 1.1)},${r2(-L * 0.42)} ${r2(wr * 0.82)},${r2(-L * 0.08)} 3,0Z`,
  ].join(" ");
}

type PetalStyle = { grads: string[]; vein: string; shade: string; light: string };

function petalRing(
  p: string,
  rand: () => number,
  count: number,
  offset: number,
  r0: number,
  [lMin, lMax]: [number, number],
  style: PetalStyle,
  opacity: number,
) {
  let out = "";
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * 360 + (rand() - 0.5) * 9;
    const L = lMin + rand() * (lMax - lMin);
    // algumas pétalas aparecem em escorço (viradas), mais estreitas e curtas
    const turned = rand() < 0.18;
    const wl = (turned ? 12 : 18) + rand() * 7;
    const wr = (turned ? 11 : 17) + rand() * 7;
    const bend = (rand() - 0.5) * 14;
    const tip = (rand() - 0.5) * 5;
    const len = turned ? L * 0.86 : L;
    const d = petalPath(len, wl, wr, bend, tip);
    const g = style.grads[Math.floor(rand() * style.grads.length)];
    const shadeLeft = rand() < 0.5;
    const half = shadeLeft
      ? `M0,-4 Q${r2(bend * 0.6 - 2)},${r2(-len * 0.5)} ${r2(bend + tip)},${r2(-len)} Q${r2(-wl * 0.9)},${r2(-len * 0.55)} -3,0Z`
      : `M0,-4 Q${r2(bend * 0.6 + 2)},${r2(-len * 0.5)} ${r2(bend + tip)},${r2(-len)} Q${r2(wr * 0.9)},${r2(-len * 0.55)} 3,0Z`;
    const streakX = (rand() - 0.5) * 6;
    out += `<g transform="rotate(${r2(a)}) translate(0 ${-r0})" opacity="${r2(opacity - rand() * 0.12)}">
      <path d="${d}" fill="url(#${p}${g})"/>
      <path d="${half}" fill="${style.shade}" opacity="${r2(0.14 + rand() * 0.12)}"/>
      <path d="M${r2(streakX)},${r2(-len * 0.22)} Q${r2(streakX + bend * 0.5 + 3)},${r2(-len * 0.55)} ${r2(bend * 0.8)},${r2(-len * 0.86)}" stroke="${style.light}" stroke-width="${r2(4 + rand() * 4)}" stroke-linecap="round" fill="none" opacity="${r2(0.22 + rand() * 0.2)}"/>
      <path d="M0,-6 Q${r2(bend * 0.55)},${r2(-len * 0.5)} ${r2(bend * 0.92)},${r2(-len * 0.9)}" stroke="${style.vein}" stroke-width="0.9" fill="none" opacity="0.32"/>
      <path d="M-4,-10 Q${r2(-wl * 0.5 + bend * 0.3)},${r2(-len * 0.45)} ${r2(-wl * 0.3 + bend * 0.6)},${r2(-len * 0.76)}" stroke="${style.vein}" stroke-width="0.6" fill="none" opacity="0.2"/>
      <path d="M4,-10 Q${r2(wr * 0.5 + bend * 0.3)},${r2(-len * 0.45)} ${r2(wr * 0.3 + bend * 0.6)},${r2(-len * 0.76)}" stroke="${style.vein}" stroke-width="0.6" fill="none" opacity="0.2"/>
    </g>`;
  }
  return out;
}

function grad(id: string, tip: string, mid: string, base: string) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${tip}"/><stop offset="0.55" stop-color="${mid}"/><stop offset="1" stop-color="${base}"/>
  </linearGradient>`;
}

/** Brácteas verdes + pétalas de trás. */
export function headBack(p = "sf", seed = 17): Layer {
  const rand = rng(seed);
  let bracts = "";
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 360 + 11 + (rand() - 0.5) * 10;
    const L = 38 + rand() * 22;
    const w = 9 + rand() * 5;
    bracts += `<path transform="rotate(${r2(a)}) translate(0 -56)" d="${petalPath(L, w, w * 0.9, (rand() - 0.5) * 10, 0)}" fill="url(#${p}gb)" opacity="0.85"/>`;
  }
  const back = petalRing(
    p,
    rand,
    23,
    7.8,
    52,
    [108, 134],
    { grads: ["b1", "b2"], vein: "#9A6416", shade: "#8A5512", light: "#F8D77C" },
    0.9,
  );
  return {
    defs:
      watercolorFilter(`${p}fb`, { warp: 9, seed: 4, edge: 0.72 }) +
      grad(`${p}b1`, "#F1BE47", "#E2A22C", "#B0701A") +
      grad(`${p}b2`, "#EDB43A", "#D9952A", "#A3641A") +
      grad(`${p}gb`, "#9AAD7E", "#7E9264", "#56693F"),
    body: `<g filter="url(#${p}fb)"><g transform="translate(200 200) scale(1 0.955)">${bracts}${back}</g></g>`,
  };
}

/** Pétalas da frente. */
export function headFront(p = "sf", seed = 29): Layer {
  const rand = rng(seed);
  const front = petalRing(
    p,
    rand,
    21,
    0,
    47,
    [96, 122],
    { grads: ["f1", "f2", "f3"], vein: "#C07E1A", shade: "#B9761A", light: "#FFF0B8" },
    0.93,
  );
  return {
    defs:
      watercolorFilter(`${p}ff`, { warp: 8, seed: 9, edge: 0.8 }) +
      grad(`${p}f1`, "#FCD872", "#F6C445", "#D48F1E") +
      grad(`${p}f2`, "#FFE08A", "#F4BE3A", "#C98418") +
      grad(`${p}f3`, "#F9CF5C", "#F0B634", "#C27C1A"),
    body: `<g filter="url(#${p}ff)"><g transform="translate(200 200) scale(1 0.955)">${front}</g></g>`,
  };
}

/** Miolo: florículos em espiral áurea, anel dourado de estames e luz suave. */
export function headCenter(p = "sf", seed = 41): Layer {
  const rand = rng(seed);
  const R = 62;
  const n = 560;
  const c = R / Math.sqrt(n);
  const golden = 137.508 * DEG;
  let florets = "";
  for (let i = 1; i < n; i++) {
    const r = c * Math.sqrt(i);
    const t = i * golden;
    const x = Math.cos(t) * r;
    const y = Math.sin(t) * r;
    const k = r / R;
    let color: string;
    const roll = rand();
    if (k < 0.32) color = roll < 0.12 ? "#6B4518" : roll < 0.6 ? "#24160B" : "#38220F";
    else if (k < 0.78) color = roll < 0.14 ? "#A06E27" : roll < 0.55 ? "#3E2512" : "#5A3618";
    else color = roll < 0.4 ? "#C99234" : roll < 0.75 ? "#DDA843" : "#8E5D1F";
    const rad = 0.8 + 1.55 * k + rand() * 0.5;
    florets += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(rad)}" fill="${color}" opacity="${r2(0.55 + rand() * 0.4)}"/>`;
  }
  let pollen = "";
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const r = 44 + rand() * 20;
    pollen += `<circle cx="${r2(Math.cos(a) * r)}" cy="${r2(Math.sin(a) * r)}" r="${r2(0.6 + rand() * 1.1)}" fill="#F6C445" opacity="${r2(0.5 + rand() * 0.4)}"/>`;
  }
  return {
    defs: `${watercolorFilter(`${p}fc`, { warp: 4, warpFreq: 0.05, seed: 13, edge: 0.7, bleed: 0.25 })}
      <filter id="${p}soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.35"/></filter>
      <radialGradient id="${p}disc">
        <stop offset="0" stop-color="#2A1A0D"/><stop offset="0.55" stop-color="#3E2511"/>
        <stop offset="0.8" stop-color="#5E3714"/><stop offset="0.93" stop-color="#8A5A1E"/><stop offset="1" stop-color="#B07A28"/>
      </radialGradient>
      <radialGradient id="${p}ring">
        <stop offset="0.68" stop-color="#A2661A" stop-opacity="0"/><stop offset="0.8" stop-color="#A2661A" stop-opacity="0.38"/>
        <stop offset="1" stop-color="#C98A2A" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${p}shade" fx="0.32" fy="0.3">
        <stop offset="0.45" stop-color="#140A04" stop-opacity="0"/><stop offset="1" stop-color="#140A04" stop-opacity="0.38"/>
      </radialGradient>`,
    body: `<g transform="translate(200 200) scale(1 0.955)">
      <circle r="${R + 30}" fill="url(#${p}ring)"/>
      <g filter="url(#${p}fc)">
        <circle r="${R}" fill="url(#${p}disc)"/>
        <g filter="url(#${p}soft)">${florets}</g>
        ${pollen}
        <circle r="${R}" fill="url(#${p}shade)"/>
        <ellipse cx="-20" cy="-22" rx="26" ry="18" fill="#FFE7A8" opacity="0.1"/>
      </g>
    </g>`,
  };
}

/**
 * Folha de girassol (cordiforme, ponta alongada). Desenhada apontando para a direita,
 * com o pecíolo preso em (4, 100) num quadro de 240×180.
 */
export function leaf(p = "lf", seed = 5, flip = false): Layer {
  const rand = rng(seed);
  const j = (v: number, s = 6) => r2(v + (rand() - 0.5) * s);
  const outline = `M40,98 C${j(20)},${j(74)} ${j(30)},${j(40)} ${j(70)},${j(36)}
    C${j(112)},${j(30)} ${j(162)},${j(40)} ${j(200)},${j(62)}
    C${j(214)},${j(70)} 226,77 236,82
    C${j(222)},${j(90)} ${j(204)},${j(100)} ${j(184)},${j(108)}
    C${j(140)},${j(128)} ${j(92)},${j(144)} ${j(58)},${j(132)}
    C${j(30)},${j(122)} ${j(24)},${j(110)} 40,98Z`;
  const rib = `M40,98 Q${j(132, 4)},${j(70, 4)} 236,82`;
  // pontos ao longo da nervura central (curva quadrática)
  const ribAt = (t: number) => {
    const x = (1 - t) ** 2 * 40 + 2 * (1 - t) * t * 132 + t * t * 236;
    const y = (1 - t) ** 2 * 98 + 2 * (1 - t) * t * 70 + t * t * 82;
    return [x, y];
  };
  let veins = "";
  for (let i = 1; i <= 6; i++) {
    const t = i / 7.4;
    const [x, y] = ribAt(t);
    const spread = (1 - t) * 52 + 10;
    veins += `<path d="M${r2(x)},${r2(y)} q${r2(spread * 0.5)},${r2(-spread * 0.55)} ${r2(spread * 0.95)},${r2(-spread * 0.62)}" />`;
    veins += `<path d="M${r2(x)},${r2(y)} q${r2(spread * 0.45)},${r2(spread * 0.5)} ${r2(spread * 0.9)},${r2(spread * 0.62)}" />`;
  }
  const lowerHalf = `M40,98 Q132,70 236,82 C204,100 140,128 58,132 C30,122 24,110 40,98Z`;
  return {
    defs:
      watercolorFilter(`${p}f`, { warp: 7, warpFreq: 0.03, seed: seed + 2, edge: 0.7, tooth: 3.2, bleed: 0.3 }) +
      `<linearGradient id="${p}g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#A9BA8C"/><stop offset="0.5" stop-color="#82966A"/><stop offset="1" stop-color="#5B6E45"/>
      </linearGradient>`,
    body: `<g filter="url(#${p}f)" ${flip ? 'transform="translate(0 180) scale(1 -1)"' : ""}>
      <path d="M2,103 Q20,100 42,98" stroke="#6E8354" stroke-width="5.5" stroke-linecap="round" fill="none"/>
      <path d="${outline}" fill="url(#${p}g)" opacity="0.94"/>
      <path d="${lowerHalf}" fill="#4A5C3B" opacity="0.2"/>
      <path d="${blobPath(110, 62, 46, 16, seed + 9, 0.3, 10)}" fill="#D3DDB2" opacity="0.26"/>
      <path d="${rib}" stroke="#EEF1D6" stroke-width="1.7" fill="none" opacity="0.55"/>
      <path d="${rib}" stroke="#4A5C3B" stroke-width="1" fill="none" opacity="0.25" transform="translate(0 1.6)"/>
      <g stroke="#EEF1D6" stroke-width="0.9" fill="none" opacity="0.4">${veins}</g>
    </g>`,
  };
}

/** Uma pétala solta, para as partículas que caem no canvas. */
export function looseSvg(seed: number) {
  const rand = rng(seed);
  const L = 46 + rand() * 10;
  const d = petalPath(L, 7 + rand() * 2, 7 + rand() * 2, (rand() - 0.5) * 8, 0);
  const tones = [
    ["#FCD872", "#F6C445", "#D48F1E"],
    ["#FFE08A", "#F4BE3A", "#C98418"],
    ["#F1BE47", "#E6A832", "#B8781C"],
  ][seed % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -62 40 66" width="80" height="132"><defs>
    ${watercolorFilter("lp", { warp: 3.2, warpFreq: 0.06, seed: seed + 1, edge: 0.78, edgeWidth: 0.8, bleed: 0.3 })}
    ${grad("lg", tones[0], tones[1], tones[2])}</defs>
    <g filter="url(#lp)"><path d="${d}" fill="url(#lg)"/>
    <path d="M0,-4 Q1,${r2(-L * 0.5)} 0,${r2(-L * 0.9)}" stroke="#FFF0B8" stroke-width="2.2" fill="none" opacity="0.4" stroke-linecap="round"/></g></svg>`;
}

/** Composição do ícone do app: girassol sobre porcelana com lavagens azuis. Sem texto. */
export function iconSvg(maskable = false) {
  const back = headBack("ib");
  const front = headFront("if");
  const center = headCenter("ic");
  const lf = leaf("il", 8);
  const s = maskable ? 0.7 : 0.86;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>${back.defs}${front.defs}${center.defs}${lf.defs}
    ${washFilter("wash", 21, 40, 0.006)}
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.5  0 0 0 0 0.42  0 0 0 0.05 0"/></filter>
  </defs>
  <rect width="1024" height="1024" fill="#FFFEFA"/>
  <rect width="1024" height="1024" filter="url(#paper)"/>
  <g filter="url(#wash)">
    <path d="${blobPath(560, 430, 400, 330, 7, 0.24)}" fill="#A8D5F2" opacity="0.5"/>
    <path d="${blobPath(640, 330, 250, 190, 12, 0.3)}" fill="#A8D5F2" opacity="0.4"/>
    <path d="${blobPath(420, 640, 250, 170, 19, 0.3)}" fill="#EAF5FC" opacity="0.8"/>
  </g>
  <g transform="translate(512 512) scale(${s}) translate(-512 -512)">
    <g transform="translate(300 720) rotate(150) scale(1.25) translate(-4 -100)">${lf.body}</g>
    <g transform="translate(512 500) rotate(-8) scale(2.1) translate(-200 -200)">${back.body}${front.body}${center.body}</g>
  </g>
</svg>`;
}
