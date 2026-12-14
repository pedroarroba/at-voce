/**
 * Medidas da moldura instantânea. A janela da foto tem exatamente a proporção
 * da foto original (nada é cortado); só o papel em volta muda de formato.
 */
export type Frame = { w: number; h: number; iw: number; ih: number; side: number; top: number; bottom: number };

export function frameFor(photoW: number, photoH: number, base: number): Frame {
  // panorâmicas extremas ganham faixas de papel, nunca corte
  const ar = Math.min(2.4, Math.max(0.42, photoW / photoH));
  const area = base * base * 0.95;
  const iw = Math.sqrt(area * ar);
  const ih = iw / ar;
  const side = Math.max(5, Math.min(iw, ih) * 0.062);
  const top = side;
  const bottom = side * 3.3;
  return { w: iw + side * 2, h: ih + top + bottom, iw, ih, side, top, bottom };
}

/** Escala uma moldura inteira (para caber numa área). */
export function scaleFrame(f: Frame, k: number): Frame {
  return { w: f.w * k, h: f.h * k, iw: f.iw * k, ih: f.ih * k, side: f.side * k, top: f.top * k, bottom: f.bottom * k };
}

/** Tamanho-base das fotos na mesa: grandes o bastante para reconhecer rostos. */
export function tableBase(vw: number, vh: number) {
  return Math.round(Math.min(270, Math.max(150, Math.min(vw, vh) * 0.47)));
}
