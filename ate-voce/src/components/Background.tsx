import { useMemo } from "react";
import { motion, useTransform } from "motion/react";
import { blobPath, rng, svg, washFilter } from "../art/watercolor.ts";
import { tiltX, tiltY } from "../lib/parallax.ts";
import { resolveVars } from "../lib/paint.ts";
import { useArtPalette } from "../lib/theme.ts";
import { Painted } from "./Painted.tsx";

/** Estrela pintada à mão: quatro pontas irregulares + um ponto de luz. */
function starPath(seed: number) {
  const r = rng(seed);
  const a = 3 + r() * 2;
  const b = 0.7 + r() * 0.4;
  return `M0,${-a} Q${b * 0.5},${-b} ${a * 0.9},0 Q${b * 0.5},${b * 0.6} 0,${a * 1.05} Q${-b * 0.6},${b * 0.5} ${-a * 0.85},0 Q${-b * 0.5},${-b * 0.5} 0,${-a}Z`;
}

export function Background() {
  const palette = useArtPalette();
  const base = useMemo(() => {
    const washes = svg(
      "0 0 1000 1000",
      {
        defs: washFilter("bgw", 41, 60, 0.004),
        body: `<g filter="url(#bgw)">
          <path d="${blobPath(860, 80, 330, 220, 2, 0.3)}" style="fill:var(--sky2)" opacity="0.9"/>
          <path d="${blobPath(120, 940, 320, 170, 6, 0.3)}" style="fill:var(--sky2)" opacity="0.8"/>
          <path d="${blobPath(930, 860, 200, 140, 15, 0.3)}" style="fill:var(--warm);opacity:calc(var(--warmth) * 0.5)"/>
        </g>`,
      },
      'width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true"',
    );
    const cloud = (seed: number) =>
      svg(
        "0 0 300 120",
        {
          defs: washFilter(`cl${seed}`, seed, 18, 0.014),
          body: `<g filter="url(#cl${seed})">
            <path d="${blobPath(150, 70, 120, 30, seed, 0.3, 12)}" style="fill:var(--cloud)" opacity="0.75"/>
            <path d="${blobPath(120, 56, 60, 26, seed + 3, 0.3, 10)}" style="fill:var(--cloud)" opacity="0.6"/>
          </g>`,
        },
        'width="100%" height="100%" aria-hidden="true"',
      );
    const r = rng(77);
    const stars = Array.from({ length: 22 }, (_, i) => ({
      x: r() * 100,
      y: r() * 62,
      s: 0.5 + r() * 0.9,
      o: 0.35 + r() * 0.55,
      d: starPath(i + 1),
      twinkle: i % 6 === 0,
      delay: r() * 8,
    }));
    return { washes, clouds: [cloud(5), cloud(12)], stars };
  }, []);
  // cores do tema “assadas” na pintura (a aquarela vira bitmap, não recalcula filtro)
  const art = useMemo(() => {
    const vars = palette as unknown as Record<string, string | number>;
    return { ...base, washes: resolveVars(base.washes, vars), clouds: base.clouds.map((c) => resolveVars(c, vars)) };
  }, [base, palette]);

  const farX = useTransform(tiltX, (v) => v * -2);
  const farY = useTransform(tiltY, (v) => v * -2);
  const cloudX = useTransform(tiltX, (v) => v * -4);
  const cloudY = useTransform(tiltY, (v) => v * -3);

  return (
    <div className="backdrop" aria-hidden="true">
      <motion.div className="backdrop-layer" style={{ x: farX, y: farY }}>
        <Painted svg={art.washes} quality={0.5} />
      </motion.div>
      <motion.div className="backdrop-layer" style={{ x: cloudX, y: cloudY }}>
        <div className="cloud cloud-a">
          <Painted svg={art.clouds[0]} pad={0.1} quality={0.6} />
        </div>
        <div className="cloud cloud-b">
          <Painted svg={art.clouds[1]} pad={0.1} quality={0.6} />
        </div>
      </motion.div>
      <svg className="stars" viewBox="0 0 100 100" preserveAspectRatio="none">
        {art.stars.map((s, i) => (
          <g key={i} transform={`translate(${s.x} ${s.y})`}>
            <path
              d={s.d}
              transform={`scale(${s.s * 0.16} ${s.s * 0.1})`}
              className={s.twinkle ? "star twinkle" : "star"}
              style={{ opacity: s.o, animationDelay: `${s.delay}s` }}
            />
          </g>
        ))}
      </svg>
      <div className="paper-grain" />
    </div>
  );
}
