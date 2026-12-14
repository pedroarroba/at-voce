/**
 * A mesa de memórias, pintada em aquarela: madeira clara com veios feitos a
 * pincel, luz do canto superior esquerdo e sombras azuladas. Mais os pequenos
 * objetos das bordas (girassol, envelope, papéis, folhas, pétalas).
 */
import { blobPath, closedCurve, organicRect, r2, rng, svg, washFilter, watercolorFilter } from "./watercolor.ts";
import { headBack, headCenter, headFront, leaf, looseSvg } from "./sunflower.ts";

/** Tampo de madeira no tamanho exato do mundo (px), para os veios não esticarem. */
export function tableSurface(W: number, H: number) {
  const rand = rng(Math.round(W * 7 + H * 3));
  const plank = 118 + rand() * 20;
  let grain = "";
  let seams = "";
  let knots = "";
  for (let y0 = -rand() * plank; y0 < H; y0 += plank) {
    // emenda entre tábuas: linha fina e irregular
    seams += `<path d="M-10,${r2(y0)} C${r2(W * 0.3)},${r2(y0 + (rand() - 0.5) * 3)} ${r2(W * 0.7)},${r2(y0 + (rand() - 0.5) * 3)} ${r2(
      W + 10,
    )},${r2(y0 + (rand() - 0.5) * 2)}"/>`;
    const lines = 5 + Math.floor(rand() * 4);
    for (let i = 0; i < lines; i++) {
      const y = y0 + ((i + 0.5) / lines) * plank + (rand() - 0.5) * 8;
      const amp = 2 + rand() * 5;
      const len = W * (0.35 + rand() * 0.7);
      const x0 = rand() * W * 0.6 - W * 0.1;
      const segs = 4;
      let d = `M${r2(x0)},${r2(y)}`;
      for (let s = 1; s <= segs; s++) {
        const x = x0 + (len * s) / segs;
        d += ` Q${r2(x - len / segs / 2)},${r2(y + (rand() - 0.5) * amp * 2)} ${r2(x)},${r2(y + (rand() - 0.5) * amp)}`;
      }
      grain += `<path d="${d}" stroke-width="${r2(0.6 + rand() * 1.2)}" opacity="${r2(0.14 + rand() * 0.2)}"/>`;
    }
    if (rand() < 0.35) {
      const kx = rand() * W;
      const ky = y0 + plank * (0.3 + rand() * 0.4);
      for (let r = 1; r <= 3; r++) {
        knots += `<ellipse cx="${r2(kx)}" cy="${r2(ky)}" rx="${r2(10 * r + rand() * 4)}" ry="${r2(3 * r + rand() * 2)}" opacity="${r2(0.22 - r * 0.05)}"/>`;
      }
    }
  }
  let washes = "";
  const n = Math.ceil((W * H) / 140000) + 3;
  for (let i = 0; i < n; i++) {
    washes += `<path d="${blobPath(rand() * W, rand() * H, 140 + rand() * 240, 40 + rand() * 70, 300 + i, 0.4)}" fill="${
      i % 3 ? "#EADBBE" : "#F6ECD8"
    }" opacity="${r2(0.35 + rand() * 0.35)}"/>`;
  }
  return svg(
    `0 0 ${W} ${H}`,
    {
      defs: `${washFilter("tw", 11, 36, 0.006)}
        ${watercolorFilter("tg", { warp: 2.2, warpFreq: 0.04, seed: 19, edge: 0.4, edgeWidth: 0.5, grain: 0.3, bleed: 0.4 })}
        <radialGradient id="tsun" cx="0.08" cy="0.04" r="0.9">
          <stop offset="0" stop-color="#FFF6D6" stop-opacity="0.95"/><stop offset="0.45" stop-color="#FFF0B8" stop-opacity="0.32"/><stop offset="1" stop-color="#FFF0B8" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="tblue" cx="0.95" cy="1" r="0.85">
          <stop offset="0" stop-color="#A8D5F2" stop-opacity="0.38"/><stop offset="0.6" stop-color="#A8D5F2" stop-opacity="0.08"/><stop offset="1" stop-color="#A8D5F2" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="tbase" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#F7EEDD"/><stop offset="1" stop-color="#EBDDC3"/>
        </linearGradient>`,
      body: `<rect width="${W}" height="${H}" fill="url(#tbase)"/>
        <g filter="url(#tw)">${washes}</g>
        <g filter="url(#tg)" fill="none">
          <g stroke="#B8986A">${grain}</g>
          <g stroke="#A88A5E" stroke-width="1.1" opacity="0.4">${seams}</g>
          <g stroke="#A7845A" stroke-width="1">${knots}</g>
        </g>
        <rect width="${W}" height="${H}" fill="url(#tblue)"/>
        <rect width="${W}" height="${H}" fill="url(#tsun)"/>`,
    },
    'width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true" focusable="false"',
  );
}

const box = (vb: string, defs: string, body: string) =>
  svg(vb, { defs, body }, 'width="100%" height="100%" overflow="visible" aria-hidden="true" focusable="false"');

export function deskSunflower() {
  const back = headBack("dsb", 23);
  const front = headFront("dsf", 31);
  const center = headCenter("dsc", 19);
  const lf = leaf("dsl", 14);
  return box(
    "0 0 400 400",
    back.defs + front.defs + center.defs + lf.defs,
    `<g transform="translate(250 300) rotate(28) translate(-4 -100)">${lf.body}</g>
     <path d="M200,220 Q250,300 330,390" stroke="#6E8354" stroke-width="9" fill="none" stroke-linecap="round" opacity="0.85"/>
     ${back.body}${front.body}${center.body}`,
  );
}

export function envelope(name: string) {
  const rand = rng(77);
  let fibers = "";
  for (let i = 0; i < 14; i++) {
    fibers += `<path d="M${r2(20 + rand() * 260)},${r2(20 + rand() * 160)} q${r2(rand() * 14)},${r2((rand() - 0.5) * 4)} ${r2(10 + rand() * 12)},${r2(
      (rand() - 0.5) * 6,
    )}" stroke="#D9CBAE" stroke-width="0.7" opacity="0.5" fill="none"/>`;
  }
  return box(
    "0 0 300 200",
    `${watercolorFilter("evf", { warp: 2.4, warpFreq: 0.03, seed: 33, edge: 0.55, edgeWidth: 0.9, grain: 0.5, bleed: 0.25 })}
     ${washFilter("evw", 5, 14, 0.02)}
     <linearGradient id="evg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFDF5"/><stop offset="1" stop-color="#F1E7D2"/></linearGradient>`,
    `<g filter="url(#evf)">
      <path d="${organicRect(8, 10, 284, 180, 5, 4, 1.4)}" fill="url(#evg)"/>
      ${fibers}
      <path d="M12,16 L150,112 L288,16" stroke="#C9B794" stroke-width="1.4" fill="none" stroke-linejoin="round"/>
      <path d="M12,186 L118,96 M288,186 L182,96" stroke="#D8C8A6" stroke-width="1" fill="none" opacity="0.8"/>
    </g>
    <g filter="url(#evw)"><path d="${blobPath(210, 150, 70, 26, 8, 0.4)}" fill="#A8D5F2" opacity="0.32"/></g>
    <g filter="url(#evf)">
      <circle cx="150" cy="110" r="17" fill="#E3A93A"/>
      <circle cx="150" cy="110" r="13" fill="#F6C445"/>
      <circle cx="146" cy="106" r="4" fill="#FFF0B8" opacity="0.8"/>
    </g>
    <text x="172" y="168" font-family="Caveat, cursive" font-size="30" fill="#285B91" opacity="0.85" transform="rotate(-4 172 168)">Para ${name}</text>`,
  );
}

/** Pedacinho de papel rasgado (fita de papel colorida). */
export function paperScrap(color: string, seed: number) {
  const rand = rng(seed);
  const pts: [number, number][] = [];
  const w = 160;
  const h = 44;
  for (let i = 0; i <= 10; i++) pts.push([10 + (w * i) / 10, 10 + (rand() - 0.5) * 3]);
  for (let i = 1; i <= 4; i++) pts.push([10 + w + (rand() - 0.5) * 7, 10 + (h * i) / 4]);
  for (let i = 10; i >= 0; i--) pts.push([10 + (w * i) / 10, 10 + h + (rand() - 0.5) * 3]);
  for (let i = 3; i >= 1; i--) pts.push([10 + (rand() - 0.5) * 7, 10 + (h * i) / 4]);
  return box(
    "0 0 180 64",
    watercolorFilter(`ps${seed}`, { warp: 3, warpFreq: 0.08, seed, edge: 0.65, edgeWidth: 0.8, grain: 0.8, bleed: 0.3 }),
    `<g filter="url(#ps${seed})"><path d="${closedCurve(pts)}" fill="${color}" opacity="0.72"/></g>`,
  );
}

export function leafSprig(seed: number) {
  const lf = leaf(`ls${seed}`, seed);
  return box("0 0 240 180", lf.defs, lf.body);
}

export function petalArt(seed: number) {
  return looseSvg(seed);
}

/** Sombra de folhagem (luz passando por uma planta fora da cena). */
export function foliageShadow() {
  const rand = rng(5);
  let leaves = "";
  for (let i = 0; i < 9; i++) {
    const x = 60 + rand() * 300;
    const y = 40 + rand() * 260;
    leaves += `<path d="${blobPath(x, y, 46 + rand() * 30, 16 + rand() * 8, 50 + i, 0.3, 10)}" transform="rotate(${r2(-50 + rand() * 100)} ${r2(x)} ${r2(
      y,
    )})"/>`;
  }
  return box(
    "0 0 420 360",
    `<filter id="fsb" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>`,
    `<g filter="url(#fsb)" fill="#17365D" opacity="0.1">${leaves}<path d="M410,0 Q300,120 180,180" stroke="#17365D" stroke-width="8" fill="none"/></g>`,
  );
}
