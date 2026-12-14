import { useEffect, useMemo, useRef } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent } from "motion/react";
import { useCalmMotion } from "../lib/motionPref.ts";
import { config } from "../config.ts";
import { targetLong, targetMs } from "../lib/countdown.ts";
import { now, waitStartMs } from "../lib/clock.ts";
import { beat } from "../lib/intro.ts";

/* Rota desenhada à mão: Nova York (alto, à esquerda) até o Brasil (embaixo, à direita). */
const ROUTE = "M26,30 C70,4 128,2 170,22 C206,40 232,52 272,64";

/** Aviãozinho visto de cima, pintado em duas camadas de azul. */
function Airplane() {
  return (
    <g>
      <path
        d="M9,0 C9.6,0 10.2,0.5 10.2,1.4 L10.2,5.6 L17.6,9.6 L17.6,11.2 L10.2,9.4 L10,14.6 L12.4,16.4 L12.4,17.6 L9,16.8 L5.6,17.6 L5.6,16.4 L8,14.6 L7.8,9.4 L0.4,11.2 L0.4,9.6 L7.8,5.6 L7.8,1.4 C7.8,0.5 8.4,0 9,0Z"
        transform="translate(-9 -9)"
        fill="#285B91"
        style={{ fill: "var(--ink2)" }}
      />
      <path d="M10.2,6.4 L16.4,9.8 L10.2,8.6Z" transform="translate(-9 -9)" fill="#A8D5F2" opacity="0.7" />
    </g>
  );
}

function Marker({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-5.2,0.4 C-5.4,-3 -2.8,-5.4 0.2,-5.2 C3.4,-5 5.4,-2.6 5.1,0.6 C4.8,3.6 2.2,5.3 -0.6,5.1 C-3.4,4.9 -5,3.2 -5.2,0.4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        opacity="0.8"
      />
      <circle r="2.3" style={{ fill }} />
    </g>
  );
}

export function TravelRoute({ arrived }: { arrived: boolean }) {
  const reduced = useCalmMotion();
  const pathRef = useRef<SVGPathElement>(null);
  const planeRef = useRef<SVGGElement>(null);
  const progress = useMotionValue(0);
  const drawn = useMotionValue(reduced ? 1 : 0);

  const share = useMemo(() => {
    const start = waitStartMs();
    const total = targetMs - start;
    if (total <= 0) return 1;
    // começa um pouquinho fora do marcador, para o avião ser visível
    return Math.min(1, Math.max(0.04, (now() - start) / total));
  }, []);

  const place = (p: number) => {
    const path = pathRef.current;
    const plane = planeRef.current;
    if (!path || !plane) return;
    const len = path.getTotalLength();
    const a = path.getPointAtLength(len * p);
    const b = path.getPointAtLength(Math.min(len, len * p + 1));
    const c = path.getPointAtLength(Math.max(0, len * p - 1));
    const angle = (Math.atan2(b.y - c.y, b.x - c.x) * 180) / Math.PI + 90;
    plane.setAttribute("transform", `translate(${a.x.toFixed(2)} ${a.y.toFixed(2)}) rotate(${angle.toFixed(1)}) scale(0.8)`);
  };
  useMotionValueEvent(progress, "change", place);

  useEffect(() => {
    const goal = arrived ? 1 : share;
    if (reduced) {
      progress.set(goal);
      place(goal);
      return;
    }
    const delay = arrived ? 0.6 : beat.route;
    const c1 = animate(drawn, 1, { duration: 0.75, delay, ease: [0.45, 0, 0.2, 1] });
    const c2 = animate(progress, goal, {
      duration: arrived ? 3.2 : 1.1,
      delay: arrived ? 0.6 : delay + 0.15,
      ease: [0.4, 0, 0.15, 1],
    });
    return () => {
      c1.stop();
      c2.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, reduced, share]);

  return (
    <footer className="route">
      <svg className="route-map" viewBox="0 0 300 80" role="img" aria-label={`Rota de ${config.rota.origem} até o ${config.rota.destino}`}>
        <defs>
          <mask id="route-drawn" maskUnits="userSpaceOnUse">
            <motion.path d={ROUTE} fill="none" stroke="#fff" strokeWidth="6" style={{ pathLength: drawn }} />
          </mask>
          <mask id="route-flown" maskUnits="userSpaceOnUse">
            <motion.path d={ROUTE} fill="none" stroke="#fff" strokeWidth="6" style={{ pathLength: progress }} />
          </mask>
        </defs>
        <path ref={pathRef} d={ROUTE} fill="none" stroke="none" />
        <g mask="url(#route-drawn)">
          <path d={ROUTE} className="route-dots" opacity="0.38" />
        </g>
        <g mask="url(#route-flown)">
          <path d={ROUTE} className="route-dots" opacity="0.9" />
        </g>
        <Marker x={26} y={30} fill="var(--ink2)" />
        <Marker x={272} y={64} fill="#F6C445" />
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: beat.route + 0.2, duration: 0.4 }}>
          <g ref={planeRef}>
            <Airplane />
          </g>
        </motion.g>
      </svg>
      <p className="route-places">
        {config.rota.origem} <span aria-label="para">→</span> {config.rota.destino}
      </p>
      <p className="route-date">{targetLong}</p>
    </footer>
  );
}
