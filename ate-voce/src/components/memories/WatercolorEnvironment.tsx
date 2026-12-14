import { Painted } from "../Painted.tsx";
import { memo, useEffect, useMemo, useState } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import { deskSunflower, envelope, foliageShadow, leafSprig, paperScrap, petalArt, tableSurface } from "../../art/table.ts";
import { config } from "../../config.ts";
import type { Decor } from "../../memories/layout.ts";

/** O tampo pintado e os objetos das bordas, no sistema de coordenadas da mesa. */
export const TableSurface = memo(function TableSurface({ W, H, decor }: { W: number; H: number; decor: Decor[] }) {
  const surface = useMemo(() => tableSurface(W, H), [W, H]);
  const art = useMemo(
    () => ({
      sunflower: deskSunflower(),
      envelope: envelope(config.nomes.ela),
      scrapBlue: paperScrap("#A8D5F2", 4),
      scrapYellow: paperScrap("#FFE08A", 6),
      leaf: leafSprig(14),
      petals: [0, 1, 2].map((i) => petalArt(i + 5)),
    }),
    [],
  );
  const ratio: Record<Decor["kind"], number> = { sunflower: 1, envelope: 200 / 300, scrapBlue: 64 / 180, scrapYellow: 64 / 180, leaf: 180 / 240, petal: 132 / 80 };
  return (
    <div className="table-surface" style={{ width: W, height: H }} aria-hidden="true">
      <div className="table-wood">
        <Painted svg={surface} quality={0.5} priority />
      </div>
      {decor.map((d, i) => {
        const html = d.kind === "petal" ? art.petals[d.seed % 3] : art[d.kind];
        const h = d.w * ratio[d.kind];
        return (
          <div
            key={i}
            className={`table-decor decor-${d.kind}`}
            style={{ width: d.w, height: h, transform: `translate(${d.x - d.w / 2}px, ${d.y - h / 2}px) rotate(${d.rot}deg)` }}
          >
            <Painted svg={html} pad={0.15} />
          </div>
        );
      })}
    </div>
  );
});

/**
 * Atmosfera em tela: luz do sol que passeia devagar, sombra de folhagem que
 * balança e uma pétala que atravessa a mesa de vez em quando. Tudo secundário.
 */
export function TableAtmosphere({ panX, panY, calm }: { panX: MotionValue<number>; panY: MotionValue<number>; calm: boolean }) {
  const foliage = useMemo(() => foliageShadow(), []);
  const fx = useTransform(panX, (v) => v * 0.06);
  const fy = useTransform(panY, (v) => v * 0.06);
  return (
    <div className="table-atmosphere" aria-hidden="true">
      <div className={`table-sun${calm ? "" : " is-alive"}`} />
      <motion.div className={`table-foliage${calm ? "" : " is-alive"}`} style={{ x: fx, y: fy }}>
        <div className="table-foliage-art">
          <Painted svg={foliage} pad={0.15} quality={0.4} />
        </div>
      </motion.div>
      {!calm && <DriftingPetals />}
    </div>
  );
}

type Drift = { id: number; y0: number; y1: number; dur: number; rot: number; size: number; seed: number };

function DriftingPetals() {
  const [items, setItems] = useState<Drift[]>([]);
  const art = useMemo(() => [0, 1, 2].map((i) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(petalArt(i + 11))}`), []);
  useEffect(() => {
    let alive = true;
    let id = 0;
    let timer: ReturnType<typeof setTimeout>;
    const spawn = () => {
      if (!alive) return;
      if (document.visibilityState === "visible") {
        const h = innerHeight;
        const item: Drift = {
          id: id++,
          y0: h * (0.1 + Math.random() * 0.5),
          y1: h * (0.35 + Math.random() * 0.6),
          dur: 11 + Math.random() * 6,
          rot: 200 + Math.random() * 260,
          size: 18 + Math.random() * 10,
          seed: Math.floor(Math.random() * 3),
        };
        setItems((list) => [...list.slice(-2), item]);
      }
      timer = setTimeout(spawn, 9000 + Math.random() * 9000);
    };
    timer = setTimeout(spawn, 2600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <>
      {items.map((p) => (
        <motion.img
          key={p.id}
          src={art[p.seed]}
          alt=""
          className="table-petal"
          style={{ width: p.size * 0.6, height: p.size }}
          initial={{ x: -40, y: p.y0, rotate: 0, opacity: 0 }}
          animate={{
            x: [-40, innerWidth * 0.35, innerWidth * 0.7, innerWidth + 40],
            y: [p.y0, p.y0 + (p.y1 - p.y0) * 0.4, p.y1 - 20, p.y1],
            rotate: p.rot,
            opacity: [0, 0.9, 0.9, 0],
          }}
          transition={{ duration: p.dur, ease: "easeInOut", times: [0, 0.35, 0.75, 1] }}
          onAnimationComplete={() => setItems((list) => list.filter((q) => q.id !== p.id))}
        />
      ))}
    </>
  );
}
