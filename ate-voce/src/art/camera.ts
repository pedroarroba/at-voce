/**
 * Câmera instantânea vintage pintada em aquarela, em camadas independentes
 * para a animação mecânica. Todas as camadas usam o mesmo quadro 260×220,
 * com a objetiva centrada em (130, 116) e a fenda de saída do filme no topo (y ≈ 55).
 */
import { type Layer, blobPath, organicRect, r2, rng, svg, watercolorFilter } from "./watercolor.ts";
import { headBack, headCenter, headFront } from "./sunflower.ts";

export const CAM_W = 260;
export const CAM_H = 220;
export const LENS = { x: 130, y: 116 };
/** Linha da fenda: o filme some abaixo dela (dentro da câmera). */
export const SLOT_Y = 55;

const box = `0 0 ${CAM_W} ${CAM_H}`;
const attrs = 'width="100%" height="100%" overflow="visible" aria-hidden="true" focusable="false"';
const paint = (layer: Layer) => svg(box, layer, attrs);

function shadow(p: string): Layer {
  return {
    defs: `<filter id="${p}sh" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="6"/></filter>
      <filter id="${p}sh2" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="2.2"/></filter>`,
    body: `<ellipse cx="134" cy="194" rx="112" ry="10" fill="#17365D" opacity="0.2" filter="url(#${p}sh)"/>
      <ellipse cx="130" cy="189" rx="98" ry="4" fill="#17365D" opacity="0.26" filter="url(#${p}sh2)"/>`,
  };
}

function body(p: string): Layer {
  const rand = rng(61);
  const outline = organicRect(18, 46, 224, 142, 30, 7, 1.1);
  let blooms = "";
  for (let i = 0; i < 7; i++) {
    blooms += `<path d="${blobPath(30 + rand() * 200, 70 + rand() * 100, 14 + rand() * 26, 8 + rand() * 14, 200 + i, 0.45, 10)}" fill="${
      i % 2 ? "#EFE2C4" : "#FFFFFF"
    }" opacity="${r2(0.22 + rand() * 0.25)}"/>`;
  }
  return {
    defs: `${watercolorFilter(`${p}b`, { warp: 3, warpFreq: 0.035, seed: 5, edge: 0.6, edgeWidth: 1, grain: 0.55, bleed: 0.25 })}
      ${watercolorFilter(`${p}s`, { warp: 2.4, warpFreq: 0.05, seed: 8, edge: 0.75, edgeWidth: 0.8, grain: 0.6, bleed: 0.3 })}
      <clipPath id="${p}clip"><path d="${outline}"/></clipPath>
      <linearGradient id="${p}g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFEF8"/><stop offset="0.5" stop-color="#F8F1E2"/><stop offset="1" stop-color="#E8DCC2"/>
      </linearGradient>
      <linearGradient id="${p}side" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.5"/><stop offset="0.35" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="0.8" stop-color="#B9A57F" stop-opacity="0"/><stop offset="1" stop-color="#B9A57F" stop-opacity="0.3"/>
      </linearGradient>
      <linearGradient id="${p}stripe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#BFE0F5"/><stop offset="0.6" stop-color="#A8D5F2"/><stop offset="1" stop-color="#86BBE2"/>
      </linearGradient>
      <radialGradient id="${p}plate" cx="0.42" cy="0.38" r="0.7">
        <stop offset="0" stop-color="#FFFDF7"/><stop offset="0.75" stop-color="#EFE6D3"/><stop offset="1" stop-color="#D8CAAA"/>
      </radialGradient>
      <linearGradient id="${p}vf" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#2D4A6C"/><stop offset="1" stop-color="#101E30"/>
      </linearGradient>`,
    body: `<g filter="url(#${p}b)">
        <path d="${outline}" fill="url(#${p}g)"/>
        <g clip-path="url(#${p}clip)">
          ${blooms}
          <path d="${organicRect(14, 46, 232, 24, 10, 3, 0.8)}" fill="#FFFFFF" opacity="0.55"/>
          <rect x="10" y="146" width="240" height="20" fill="url(#${p}stripe)" opacity="0.88"/>
          <rect x="10" y="168" width="240" height="4.5" fill="#F6C445" opacity="0.75"/>
          <path d="${outline}" fill="url(#${p}side)"/>
          <path d="${blobPath(130, 186, 120, 14, 17, 0.2)}" fill="#B9A57F" opacity="0.22"/>
        </g>
        <path d="${outline}" fill="none" stroke="#8C7856" stroke-width="1.1" opacity="0.32"/>
      </g>
      <g filter="url(#${p}s)">
        <circle cx="${LENS.x}" cy="${LENS.y + 2}" r="55" fill="#CDBE9C" opacity="0.45"/>
        <circle cx="${LENS.x}" cy="${LENS.y}" r="53" fill="url(#${p}plate)"/>
        <circle cx="${LENS.x}" cy="${LENS.y}" r="53" fill="none" stroke="#A8957099" stroke-width="1"/>
        <path d="${organicRect(34, 64, 34, 22, 7, 11, 0.6)}" fill="#E3D8BF"/>
        <path d="${organicRect(37, 66.5, 28, 17, 5, 12, 0.5)}" fill="url(#${p}vf)"/>
        <path d="M41,70 L52,69 L41,78Z" fill="#FFFFFF" opacity="0.45"/>
        <circle cx="62" cy="80" r="1.2" fill="#A8D5F2" opacity="0.8"/>
      </g>`,
  };
}

function slot(p: string): Layer {
  return {
    defs: watercolorFilter(`${p}sl`, { warp: 1.6, warpFreq: 0.06, seed: 21, edge: 0.6, edgeWidth: 0.6, grain: 0.4, bleed: 0.2 }),
    body: `<g filter="url(#${p}sl)">
      <path d="${organicRect(70, 50.5, 120, 8.5, 4, 31, 0.5)}" fill="#2B2722" opacity="0.9"/>
      <path d="M74,58.6 Q130,61 186,58.6" stroke="#FFFFFF" stroke-width="1.6" fill="none" opacity="0.75" stroke-linecap="round"/>
      <path d="M76,52 L184,52" stroke="#000000" stroke-width="1" opacity="0.25"/>
    </g>`,
  };
}

function flash(p: string): Layer {
  let ribs = "";
  for (let x = 186; x <= 222; x += 4.5) ribs += `<path d="M${x},66 L${x + 0.6},87" stroke="#D3CBB9" stroke-width="1" opacity="0.8"/>`;
  return {
    defs: `${watercolorFilter(`${p}fl`, { warp: 1.8, warpFreq: 0.05, seed: 41, edge: 0.65, edgeWidth: 0.7, grain: 0.5, bleed: 0.2 })}
      <linearGradient id="${p}flg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEE9DD"/></linearGradient>`,
    body: `<g filter="url(#${p}fl)">
      <path d="${organicRect(179, 61, 48, 30, 7, 51, 0.6)}" fill="#D9CDB1"/>
      <path d="${organicRect(182, 63.5, 42, 25, 5, 52, 0.5)}" fill="url(#${p}flg)"/>
      ${ribs}
      <path d="M185,66 L205,66" stroke="#FFFFFF" stroke-width="2" opacity="0.9" stroke-linecap="round"/>
    </g>`,
  };
}

function flashGlow(p: string): Layer {
  return {
    defs: `<filter id="${p}fg" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="9"/></filter>`,
    body: `<ellipse cx="203" cy="76" rx="34" ry="24" fill="#FFFBEA" filter="url(#${p}fg)"/>
      <path d="${organicRect(182, 63.5, 42, 25, 5, 52, 0.5)}" fill="#FFFEF6"/>`,
  };
}

function button(p: string): Layer {
  return {
    defs: `${watercolorFilter(`${p}bt`, { warp: 1.8, warpFreq: 0.06, seed: 71, edge: 0.75, edgeWidth: 0.8, grain: 0.55, bleed: 0.3 })}
      <radialGradient id="${p}btg" cx="0.38" cy="0.34" r="0.75">
        <stop offset="0" stop-color="#FFE08A"/><stop offset="0.6" stop-color="#F6C445"/><stop offset="1" stop-color="#D99A26"/>
      </radialGradient>`,
    body: `<g filter="url(#${p}bt)">
      <circle cx="54" cy="122" r="14" fill="#C9B48C" opacity="0.6"/>
      <circle cx="54" cy="121" r="12.5" fill="#B9792040"/>
      <circle cx="54" cy="120" r="11" fill="url(#${p}btg)"/>
      <ellipse cx="50.5" cy="116.5" rx="4.4" ry="2.8" fill="#FFF0B8" opacity="0.85" transform="rotate(-24 50.5 116.5)"/>
    </g>`,
  };
}

function barrel(p: string): Layer {
  return {
    defs: `${watercolorFilter(`${p}br`, { warp: 1.6, warpFreq: 0.05, seed: 81, edge: 0.7, edgeWidth: 0.8, grain: 0.5, bleed: 0.25 })}
      <radialGradient id="${p}brg" cx="0.4" cy="0.35" r="0.75">
        <stop offset="0" stop-color="#FAF6EC"/><stop offset="0.7" stop-color="#DCD3C0"/><stop offset="1" stop-color="#B3A78D"/>
      </radialGradient>`,
    body: `<g filter="url(#${p}br)">
      <circle cx="${LENS.x}" cy="${LENS.y}" r="45" fill="url(#${p}brg)"/>
      <circle cx="${LENS.x}" cy="${LENS.y}" r="45" fill="none" stroke="#8F8269" stroke-width="1" opacity="0.5"/>
      <path d="M${LENS.x - 38},${LENS.y - 20} A44,44 0 0 1 ${LENS.x + 8},${LENS.y - 43}" stroke="#FFFFFF" stroke-width="2.4" fill="none" opacity="0.7" stroke-linecap="round"/>
    </g>`,
  };
}

function ticks(r0: number, r1: number, n: number, color: string, width: number, opacity: number, offset = 0) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const a = ((i / n) * 360 + offset) * (Math.PI / 180);
    out += `<path d="M${r2(LENS.x + Math.cos(a) * r0)},${r2(LENS.y + Math.sin(a) * r0)} L${r2(LENS.x + Math.cos(a) * r1)},${r2(
      LENS.y + Math.sin(a) * r1,
    )}" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
  }
  return out;
}

/** Anel externo azul-marinho com marcações de distância (gira no foco). */
function ringA(p: string): Layer {
  return {
    defs: watercolorFilter(`${p}ra`, { warp: 1.2, warpFreq: 0.06, seed: 91, edge: 0.8, edgeWidth: 0.7, grain: 0.45, bleed: 0.2 }),
    body: `<g filter="url(#${p}ra)">
      <circle cx="${LENS.x}" cy="${LENS.y}" r="38" fill="#17365D"/>
      ${ticks(33, 36.5, 30, "#EAF5FC", 1, 0.55)}
      ${ticks(31.5, 36.5, 6, "#EAF5FC", 1.3, 0.8, 3)}
      <circle cx="${LENS.x + 34}" cy="${LENS.y}" r="1.8" fill="#F6C445"/>
    </g>`,
  };
}

/** Anel interno azul-oceano serrilhado (gira ao contrário). */
function ringB(p: string): Layer {
  return {
    defs: watercolorFilter(`${p}rb`, { warp: 1, warpFreq: 0.07, seed: 93, edge: 0.8, edgeWidth: 0.6, grain: 0.4, bleed: 0.2 }),
    body: `<g filter="url(#${p}rb)">
      <circle cx="${LENS.x}" cy="${LENS.y}" r="29.5" fill="#285B91"/>
      ${ticks(26.5, 29.5, 40, "#0F2847", 1.1, 0.6)}
      <circle cx="${LENS.x}" cy="${LENS.y}" r="25.5" fill="#1D446F"/>
    </g>`,
  };
}

function glass(p: string): Layer {
  return {
    defs: `<radialGradient id="${p}gl" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#07111E"/><stop offset="0.55" stop-color="#0D2036"/><stop offset="0.86" stop-color="#1E4C7A"/><stop offset="1" stop-color="#3B6E9F"/>
      </radialGradient>`,
    body: `<circle cx="${LENS.x}" cy="${LENS.y}" r="21.5" fill="url(#${p}gl)"/>
      <circle cx="${LENS.x}" cy="${LENS.y}" r="12" fill="none" stroke="#3B6E9F" stroke-width="0.8" opacity="0.5"/>`,
  };
}

/** Lâminas do diafragma: um disco escuro que fecha e reabre no disparo. */
function iris(): Layer {
  let blades = "";
  for (let i = 0; i < 6; i++) {
    blades += `<path d="M${LENS.x},${LENS.y} L${LENS.x + 22},${LENS.y - 4} A22,22 0 0 1 ${LENS.x + 14},${LENS.y + 17}Z" transform="rotate(${
      i * 60
    } ${LENS.x} ${LENS.y})" fill="#0A1626" stroke="#1E3A5C" stroke-width="0.6"/>`;
  }
  return { defs: "", body: blades };
}

function reflections(p: string): Layer {
  return {
    defs: `<filter id="${p}rf" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.6"/></filter>
      <filter id="${p}rf2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>`,
    body: `<g filter="url(#${p}rf)">
        <path d="M${LENS.x - 15},${LENS.y - 4} A16,16 0 0 1 ${LENS.x - 2},${LENS.y - 16}" stroke="#FFFFFF" stroke-width="3" fill="none" opacity="0.8" stroke-linecap="round"/>
        <circle cx="${LENS.x + 8}" cy="${LENS.y - 10}" r="1.8" fill="#FFFFFF" opacity="0.85"/>
      </g>
      <ellipse cx="${LENS.x + 9}" cy="${LENS.y + 10}" rx="8" ry="4.5" fill="#A8D5F2" opacity="0.4" filter="url(#${p}rf2)" transform="rotate(-35 ${LENS.x + 9} ${LENS.y + 10})"/>
      <path d="M${LENS.x - 30},${LENS.y + 14} A33,33 0 0 0 ${LENS.x + 6},${LENS.y + 33}" stroke="#EAF5FC" stroke-width="1.6" fill="none" opacity="0.35" stroke-linecap="round"/>`,
  };
}

/** Raminho com um girassol em miniatura pintado na lateral da câmera. */
function decor(p: string): Layer {
  const back = headBack(`${p}hb`, 5);
  const front = headFront(`${p}hf`, 9);
  const center = headCenter(`${p}hc`, 7);
  return {
    defs: back.defs + front.defs + center.defs + watercolorFilter(`${p}lv`, { warp: 1.6, warpFreq: 0.06, seed: 12, edge: 0.7, edgeWidth: 0.6, tooth: 1, bleed: 0.3 }),
    body: `<g filter="url(#${p}lv)">
        <path d="M214,160 Q206,146 210,128" stroke="#6E8354" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <path d="M208,148 C200,146 194,140 192,133 C200,134 206,139 208,148Z" fill="#82966A" opacity="0.9"/>
        <path d="M211,141 C218,139 224,134 226,128 C218,128 213,133 211,141Z" fill="#9AAD7E" opacity="0.85"/>
      </g>
      <g transform="translate(210 124) scale(0.085) translate(-200 -200)">${back.body}${front.body}${center.body}</g>`,
  };
}

export type CameraArt = Record<
  "shadow" | "body" | "slot" | "flash" | "flashGlow" | "button" | "barrel" | "ringA" | "ringB" | "glass" | "iris" | "reflections" | "decor",
  string
>;

const cache = new Map<string, CameraArt>();
/** Pinta (uma vez por prefixo) todas as camadas da câmera. */
export function cameraArt(p: string): CameraArt {
  let art = cache.get(p);
  if (!art) {
    art = {
      shadow: paint(shadow(p)),
      body: paint(body(p)),
      slot: paint(slot(p)),
      flash: paint(flash(p)),
      flashGlow: paint(flashGlow(p)),
      button: paint(button(p)),
      barrel: paint(barrel(p)),
      ringA: paint(ringA(p)),
      ringB: paint(ringB(p)),
      glass: paint(glass(p)),
      iris: paint(iris()),
      reflections: paint(reflections(p)),
      decor: paint(decor(p)),
    };
    cache.set(p, art);
  }
  return art;
}
