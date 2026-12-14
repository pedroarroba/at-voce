import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isSceneCovered, onSceneChange } from "../lib/scene.ts";
import { motion, useTransform } from "motion/react";
import { useCalmMotion } from "../lib/motionPref.ts";
import { headBack, headCenter, headFront, leaf } from "../art/sunflower.ts";
import { blobPath, svg, washFilter } from "../art/watercolor.ts";
import { requestOrientation, tiltX, tiltY } from "../lib/parallax.ts";
import { burst } from "../lib/petals.ts";
import { beat, haptic, playIntro } from "../lib/intro.ts";
import { resolveVars } from "../lib/paint.ts";
import { useArtPalette } from "../lib/theme.ts";
import { Painted, usePaintGroup } from "./Painted.tsx";

/* Palco de desenho: 400 × 520. Tudo é posicionado nesse espaço e escalado. */
const W = 400;
const H = 500;
const BASE = { x: 200, y: 548 };
const TIP0 = { x: 206, y: 196 };
const CTRL0 = { x: 188, y: 376 };
const HEAD = 300;
const HEAD_TILT = -7;
const LEAF_W = 240 * 0.62;
const LEAF_H = 180 * 0.62;
const LEAF_AX = 4 * 0.62;
const LEAF_AY = 100 * 0.62;

/** Ruído suave 1D: dá ao vento rajadas e calmarias que nunca se repetem igual. */
function noise(x: number) {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

type Spring = { x: number; v: number };
const spring = (x = 0): Spring => ({ x, v: 0 });
function step(s: Spring, target: number, k: number, c: number, dt: number) {
  s.v += (-k * (s.x - target) - c * s.v) * dt;
  s.x += s.v * dt;
}
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

function rotateAround(p: { x: number; y: number }, deg: number) {
  const a = (deg * Math.PI) / 180;
  const dx = p.x - BASE.x;
  const dy = p.y - BASE.y;
  return { x: BASE.x + dx * Math.cos(a) - dy * Math.sin(a), y: BASE.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

function quad(t: number, a: { x: number; y: number }, c: { x: number; y: number }, b: { x: number; y: number }) {
  const m = 1 - t;
  return { x: m * m * a.x + 2 * m * t * c.x + t * t * b.x, y: m * m * a.y + 2 * m * t * c.y + t * t * b.y };
}

export function Sunflower({ bloom }: { bloom: boolean }) {
  const reduced = useCalmMotion();
  const heroRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const leafLRef = useRef<HTMLDivElement>(null);
  const leafRRef = useRef<HTMLDivElement>(null);
  const foreRef = useRef<HTMLDivElement>(null);
  const stemRef = useRef<SVGPathElement>(null);
  const stemLightRef = useRef<SVGPathElement>(null);
  const stemShadeRef = useRef<SVGPathElement>(null);
  const bloomRef = useRef(bloom);
  const stateRef = useRef<ReturnType<typeof makeState> | null>(null);
  const lastBurst = useRef(0);
  const [scale, setScale] = useState(0);
  const [revealed, setRevealed] = useState(!playIntro);

  bloomRef.current = bloom;
  const palette = useArtPalette();
  const [artReady, onArt] = usePaintGroup(7);

  /* Arte pintada uma vez (SVG + filtros de aquarela), depois só transformada. */
  const art = useMemo(() => {
    const wash = {
      defs: washFilter("hw", 31, 34, 0.007),
      body: `<g filter="url(#hw)">
        <path d="${blobPath(212, 214, 196, 176, 5, 0.26)}" style="fill:var(--sky1)" opacity="0.55"/>
        <path d="${blobPath(258, 146, 124, 92, 14, 0.32)}" style="fill:var(--sky1)" opacity="0.38"/>
        <path d="${blobPath(150, 318, 150, 92, 23, 0.3)}" style="fill:var(--sky2)" opacity="0.75"/>
        <path d="${blobPath(296, 108, 70, 58, 8, 0.3)}" style="fill:var(--warm);opacity:calc(var(--warmth) * 0.75)"/>
      </g>`,
    };
    return {
      wash: svg(`0 0 ${W} ${H}`, wash, 'width="100%" height="100%" overflow="visible" aria-hidden="true"'),
      back: svg("0 0 400 400", headBack("hb"), 'width="100%" height="100%"'),
      front: svg("0 0 400 400", headFront("hf"), 'width="100%" height="100%"'),
      center: svg("0 0 400 400", headCenter("hc"), 'width="100%" height="100%"'),
      leafL: svg("0 0 240 180", leaf("la", 5, true), 'width="100%" height="100%" overflow="visible"'),
      leafR: svg("0 0 240 180", leaf("lb", 11), 'width="100%" height="100%" overflow="visible"'),
      fore: svg("0 0 240 180", leaf("lc", 19), 'width="100%" height="100%" overflow="visible"'),
    };
  }, []);

  const washSvg = useMemo(() => resolveVars(art.wash, palette as unknown as Record<string, string | number>), [art.wash, palette]);
  // pinta na nitidez da escala atual do palco (arredondada, para não repintar à toa)
  const paintScale = scale ? Math.max(0.6, Math.ceil(scale * 4) / 4) : 0;

  /* Escala o palco para a largura disponível. */
  useLayoutEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    // mede já (sem esperar o primeiro aviso do ResizeObserver)
    if (el.clientWidth) setScale(el.clientWidth / W);
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Física do vento. */
  useEffect(() => {
    const st = makeState(playIntro && !reduced);
    stateRef.current = st;

    const render = () => {
      const tip = rotateAround(TIP0, st.stem.x);
      const ctrl = rotateAround(CTRL0, st.stem.x * 0.58);
      const d = `M${BASE.x},${BASE.y} Q${ctrl.x.toFixed(2)},${ctrl.y.toFixed(2)} ${tip.x.toFixed(2)},${tip.y.toFixed(2)}`;
      stemRef.current?.setAttribute("d", d);
      stemLightRef.current?.setAttribute("d", d);
      stemShadeRef.current?.setAttribute("d", d);
      const b = st.bloom.x;
      if (headRef.current)
        headRef.current.style.transform = `translate3d(${tip.x - HEAD / 2}px, ${tip.y - HEAD / 2}px, 0) rotate(${HEAD_TILT + st.head.x}deg)`;
      if (backRef.current) backRef.current.style.transform = `rotate(${st.back.x - st.head.x}deg) scale(${b * 1.01})`;
      if (frontRef.current) frontRef.current.style.transform = `rotate(${st.front.x - st.head.x}deg) scale(${Math.pow(b, 1.25)})`;
      if (centerRef.current) centerRef.current.style.transform = `scale(${1 + (b - 1) * 0.35})`;
      const pl = quad(0.56, BASE, ctrl, tip);
      const pr = quad(0.34, BASE, ctrl, tip);
      if (leafLRef.current)
        leafLRef.current.style.transform = `translate3d(${pl.x - LEAF_AX}px, ${pl.y - LEAF_AY}px, 0) rotate(${194 + st.leafL.x}deg)`;
      if (leafRRef.current)
        leafRRef.current.style.transform = `translate3d(${pr.x - LEAF_AX}px, ${pr.y - LEAF_AY}px, 0) rotate(${-8 + st.leafR.x}deg)`;
      if (foreRef.current) foreRef.current.style.transform = `rotate(${-30 + st.fore.x}deg)`;
    };

    // desenha já a pose inicial: sem vento, o laço abaixo não redesenha nada
    render();
    if (reduced) return;

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      st.t += dt;
      const t = st.t;
      // vento: calmarias longas, brisa de fundo e rajadas ocasionais
      const calm = smooth(((noise(t * 0.045 + 50) * 0.5 + 0.5) - 0.3) / 0.38);
      const breeze = noise(t * 0.11);
      const gust = Math.max(0, noise(t * 0.29 + 10));
      const w = calm * (0.5 * breeze + 0.95 * gust * gust + 0.1 * Math.sin(t * 1.9));
      st.wind = w;

      step(st.stem, w * 2.4, 12, 2.2, dt);
      step(st.head, st.stem.x * 1.7 + w * 1.1, 20, 3.2, dt);
      step(st.back, st.head.x + w * 0.9 + noise(t * 0.8 + 3) * 0.5 * calm, 34, 3.6, dt);
      step(st.front, st.head.x + w * 0.45 + noise(t * 0.7 + 7) * 0.35 * calm, 42, 4.2, dt);
      step(st.leafL, st.stem.x * 1.1 - w * 5.5 + noise(t * 0.9 + 1) * 2 * calm, 9, 1.5, dt);
      step(st.leafR, st.stem.x * 1.1 + w * 5 + noise(t * 0.83 + 4) * 2 * calm, 9.5, 1.5, dt);
      step(st.fore, w * 4 + noise(t * 0.6 + 9) * 1.6 * calm, 8, 1.6, dt);
      step(st.bloom, bloomRef.current ? 1.075 : 1, 26, 5.2, dt);
      // nas calmarias tudo assenta: sem mudança visível, não redesenha (economiza bateria)
      const springs = [st.stem, st.head, st.back, st.front, st.leafL, st.leafR, st.fore, st.bloom];
      const energy = springs.reduce((m, s) => Math.max(m, Math.abs(s.v)), 0);
      if (energy > 0.004 || Math.abs(st.stem.x - st.drawn) > 0.002) {
        st.drawn = st.stem.x;
        render();
      }
      raf = requestAnimationFrame(frame);
    };
    const play = () => {
      cancelAnimationFrame(raf);
      // pausa quando o app some ou quando a mesa de memórias cobre a tela
      if (document.visibilityState === "hidden" || isSceneCovered()) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    play();
    document.addEventListener("visibilitychange", play);
    const offScene = onSceneChange(play);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", play);
      offScene();
    };
  }, [reduced]);

  /* Toque: a flor responde na direção do dedo e solta algumas pétalas. */
  const touch = (clientX: number | null) => {
    requestOrientation();
    const st = stateRef.current;
    const head = headRef.current;
    if (!st || !head || reduced) return;
    const r = head.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dir = clientX == null ? (Math.random() < 0.5 ? -1 : 1) * 0.6 : (clientX - cx) / (r.width / 2);
    dir = Math.max(-1, Math.min(1, dir));
    if (Math.abs(dir) < 0.2) dir = dir < 0 ? -0.35 : 0.35;
    st.stem.v += dir * 16;
    st.head.v += dir * 34;
    st.back.v += dir * 58;
    st.front.v += dir * 74;
    st.leafL.v += dir * (24 + Math.random() * 12);
    st.leafR.v += dir * (24 + Math.random() * 12);
    haptic(10);

    const now = performance.now();
    if (now - lastBurst.current < 900) return;
    lastBurst.current = now;
    const count = 2 + Math.round(Math.random());
    const pts = Array.from({ length: count }, () => {
      const a = Math.PI * (dir > 0 ? -0.15 + Math.random() * 1.1 : 0.05 + Math.random() * 1.1) + (dir > 0 ? 0 : Math.PI * 0.05);
      const rad = r.width * (0.3 + Math.random() * 0.12);
      return { x: cx + Math.cos(a) * rad * (dir > 0 ? 1 : -1), y: cy + Math.sin(a) * rad * 0.9 };
    });
    burst(pts, dir);
  };

  const wash = useTransform(tiltX, (v) => v * -3);
  const washY = useTransform(tiltY, (v) => v * -2.5);
  const plantX = useTransform(tiltX, (v) => v * 5);
  const plantY = useTransform(tiltY, (v) => v * 4);
  const foreX = useTransform(tiltX, (v) => v * 8);
  const foreY = useTransform(tiltY, (v) => v * 6);

  return (
    <div
      ref={heroRef}
      className={reduced ? "hero is-still" : "hero"}
      role={reduced ? "img" : "button"}
      tabIndex={reduced ? undefined : 0}
      aria-label={
        reduced
          ? "Girassol pintado em aquarela."
          : "Girassol pintado em aquarela, balançando com a brisa. Toque para soltar algumas pétalas."
      }
      onPointerDown={(e) => touch(e.clientX)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          touch(null);
        }
      }}
    >
      <div className="hero-stage" style={{ width: W, height: H, transform: `scale(${scale})`, opacity: scale && artReady ? 1 : 0, transition: "opacity 0.5s ease" }}>
        <motion.div
          className="layer"
          style={{ x: wash, y: washY }}
          initial={playIntro ? { opacity: 0, scale: 0.94 } : { opacity: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: playIntro ? 1.1 : 0.4, ease: [0.22, 1, 0.36, 1], delay: beat.wash }}
        >
          <div className="absolute inset-0">
            <Painted svg={washSvg} pad={0.15} scale={paintScale} quality={0.7} priority onReady={onArt} />
          </div>
        </motion.div>

        <motion.div
          className={revealed ? "layer" : "layer reveal-mask"}
          style={{ x: plantX, y: plantY }}
          initial={playIntro ? { "--reveal": "0%", opacity: 0.6 } : { opacity: 0 }}
          animate={{ "--reveal": "160%", opacity: 1 }}
          transition={{ duration: playIntro ? 1.15 : 0.4, ease: [0.33, 1, 0.68, 1], delay: beat.flower }}
          onAnimationComplete={() => setRevealed(true)}
        >
          <svg className="stem" width={W} height={H + 60} viewBox={`0 0 ${W} ${H + 60}`} aria-hidden="true">
            <defs>
              <linearGradient id="stem-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#7E9264" />
                <stop offset="0.6" stopColor="#6E8354" />
                <stop offset="1" stopColor="#6E8354" stopOpacity="0" />
              </linearGradient>
            </defs>
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path ref={stemShadeRef} stroke="#4A5C3B" strokeOpacity="0.35" strokeWidth="9" transform="translate(1.6 0)" />
              <path ref={stemRef} stroke="url(#stem-fade)" strokeWidth="7.5" />
              <path ref={stemLightRef} stroke="#C9D6A8" strokeOpacity="0.45" strokeWidth="2" transform="translate(-1.6 0)" />
            </g>
          </svg>
          <div ref={leafLRef} className="leaf" style={{ width: LEAF_W, height: LEAF_H, transformOrigin: `${LEAF_AX}px ${LEAF_AY}px` }}>
            <Painted svg={art.leafL} pad={0.2} scale={paintScale} priority onReady={onArt} />
          </div>
          <div ref={leafRRef} className="leaf" style={{ width: LEAF_W, height: LEAF_H, transformOrigin: `${LEAF_AX}px ${LEAF_AY}px` }}>
            <Painted svg={art.leafR} pad={0.2} scale={paintScale} priority onReady={onArt} />
          </div>
          <div ref={headRef} className="head" style={{ width: HEAD, height: HEAD }}>
            <div ref={backRef} className="head-layer">
              <Painted svg={art.back} pad={0.08} scale={paintScale * 1.08} priority onReady={onArt} />
            </div>
            <div ref={frontRef} className="head-layer">
              <Painted svg={art.front} pad={0.08} scale={paintScale * 1.08} priority onReady={onArt} />
            </div>
            <div ref={centerRef} className="head-layer">
              <Painted svg={art.center} pad={0.08} scale={paintScale * 1.08} priority onReady={onArt} />
            </div>
          </div>
        </motion.div>

        <motion.div
          className="layer pointer-events-none"
          style={{ x: foreX, y: foreY }}
          initial={{ opacity: 0, y: playIntro ? 18 : 0 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 70, damping: 16, delay: beat.flower + 0.35 }}
        >
          <div
            ref={foreRef}
            className="leaf fore-leaf"
            style={{ width: 240, height: 180, transformOrigin: "4px 100px" }}
          >
            <Painted svg={art.fore} pad={0.2} scale={paintScale} onReady={onArt} />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function makeState(intro: boolean) {
  return {
    t: Math.random() * 200,
    wind: 0,
    drawn: Number.NaN,
    stem: spring(intro ? 3.5 : 0),
    head: spring(intro ? 6 : 0),
    back: spring(intro ? 10 : 0),
    front: spring(intro ? -8 : 0),
    leafL: spring(intro ? -16 : 0),
    leafR: spring(intro ? 14 : 0),
    fore: spring(intro ? 10 : 0),
    bloom: spring(intro ? 0.86 : 1),
  };
}
