/**
 * Pinta cada arte SVG em aquarela UMA vez num bitmap e devolve uma URL de imagem.
 *
 * Os filtros de aquarela (turbulência, deslocamento, erosão) são caríssimos. Como
 * SVG em linha, o navegador pode refazê-los a cada quadro quando algo se move ou
 * quando uma cor do tema muda — no iPhone e no iPad isso trava a tela inteira.
 * Como bitmap, a arte vira uma imagem comum: mover, girar e escalar é quase grátis.
 */

type Job = { key: string; svg: string; w: number; h: number; resolve: (url: string) => void };

const cache = new Map<string, Promise<string>>();
const queue: Job[] = [];
let running = false;

/** Limite de pixels por arte (memória de GPU em aparelhos móveis). */
const MAX_PIXELS = 5_000_000;
const MAX_SIDE = 4096;

export function pixelRatio(quality = 1) {
  const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
  return Math.max(1, Math.min(2, dpr) * quality);
}

/** Troca o viewBox (com margem para o que transborda) e fixa o tamanho em pixels. */
export function prepareSvg(svg: string, w: number, h: number, pad: number) {
  const open = svg.indexOf("<svg");
  const close = svg.indexOf(">", open);
  let tag = svg.slice(open, close);
  const vb = /viewBox="([^"]+)"/.exec(tag);
  if (vb && pad > 0) {
    const [x, y, vw, vh] = vb[1].split(/[\s,]+/).map(Number);
    const nb = [x - vw * pad, y - vh * pad, vw * (1 + 2 * pad), vh * (1 + 2 * pad)].map((n) => Math.round(n * 100) / 100).join(" ");
    tag = tag.replace(vb[0], `viewBox="${nb}"`);
  }
  tag = tag.replace(/\s(width|height)="[^"]*"/g, "").replace(/\soverflow="[^"]*"/g, "");
  tag += ` width="${w}" height="${h}"`;
  return svg.slice(0, open) + tag + svg.slice(close);
}

async function run(job: Job) {
  const svgUrl = URL.createObjectURL(new Blob([job.svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = svgUrl;
    await img.decode();
    try {
      const canvas = document.createElement("canvas");
      canvas.width = job.w;
      canvas.height = job.h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("sem canvas");
      ctx.drawImage(img, 0, 0, job.w, job.h);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      canvas.width = canvas.height = 0;
      if (!blob) throw new Error("sem blob");
      URL.revokeObjectURL(svgUrl);
      job.resolve(URL.createObjectURL(blob));
    } catch {
      // navegador que não deixa ler o canvas: a própria imagem SVG já é um bitmap em cache
      job.resolve(svgUrl);
    }
  } catch {
    job.resolve(svgUrl);
  }
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const job = queue.shift()!;
    await run(job);
    // devolve o fôlego ao navegador entre uma pintura e outra
    await new Promise((r) => setTimeout(r, 0));
  }
  running = false;
}

/**
 * Bitmap da arte no tamanho pedido (em pixels de tela, já com densidade).
 * `priority` põe a arte na frente da fila (o que aparece primeiro na tela).
 */
export function paint(svg: string, cssW: number, cssH: number, opts: { pad?: number; quality?: number; priority?: boolean } = {}) {
  const pad = opts.pad ?? 0;
  const k = pixelRatio(opts.quality);
  let w = cssW * (1 + 2 * pad) * k;
  let h = cssH * (1 + 2 * pad) * k;
  const shrink = Math.min(1, Math.sqrt(MAX_PIXELS / (w * h)), MAX_SIDE / w, MAX_SIDE / h);
  w = Math.max(1, Math.round(w * shrink));
  h = Math.max(1, Math.round(h * shrink));
  // tamanhos parecidos reaproveitam a mesma pintura
  const qw = Math.ceil(w / 16) * 16;
  const qh = Math.round((qw * h) / w);
  const key = `${qw}x${qh}|${pad}|${svg}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = new Promise<string>((resolve) => {
      const job = { key, svg: prepareSvg(svg, qw, qh, pad), w: qw, h: qh, resolve };
      if (opts.priority) queue.unshift(job);
      else queue.push(job);
    });
    cache.set(key, hit);
    void pump();
  }
  return hit;
}

/** Troca `var(--nome)` pelas cores do tema e resolve `calc(a * b)` simples. */
export function resolveVars(svg: string, vars: Record<string, string | number>) {
  return svg
    .replace(/var\(--([a-z0-9-]+)\)/g, (m, name: string) => {
      const key = name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
      return key in vars ? String(vars[key]) : m;
    })
    .replace(/calc\(\s*([\d.]+)\s*\*\s*([\d.]+)\s*\)/g, (_, a: string, b: string) => String(Math.round(Number(a) * Number(b) * 1000) / 1000));
}
