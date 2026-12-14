import { useEffect } from "react";
import { motion } from "motion/react";
import { useCalmMotion } from "../lib/motionPref.ts";
import { config } from "../config.ts";
import { drift } from "../lib/petals.ts";
import { haptic } from "../lib/intro.ts";

/** O dia do reencontro: as palavras chegam uma de cada vez, sem pressa. */
export function Reunion({ fresh }: { fresh: boolean }) {
  const reduced = useCalmMotion();
  const [first, second, third] = config.textos.reencontro;
  const start = fresh ? 1.2 : 0.5;
  const gap = fresh ? 1.5 : 0.7;

  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => {
      drift(fresh ? 11 : 6, fresh ? 340 : 520);
      if (fresh) haptic(20);
    }, start * 1000 - 400);
    return () => clearTimeout(t);
  }, [fresh, reduced, start]);

  const line = (delay: number) => ({
    initial: { opacity: 0, y: reduced ? 0 : 14, filter: reduced ? "none" : "blur(6px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { delay, duration: 1.2, ease: [0.22, 1, 0.36, 1] as const },
  });

  // “Finalmente, você.” → destaca o “você” como na manchete
  const [lead, tail] = first.split(/(você\.?)$/).filter(Boolean);

  return (
    <section className="reunion" aria-live="polite">
      <motion.h1 className="headline reunion-first" {...line(start)}>
        {lead}
        {tail && <em className="hand">{tail}</em>}
      </motion.h1>
      <motion.p className="reunion-second" {...line(start + gap)}>
        {second}
      </motion.p>
      <motion.p className="reunion-third hand" {...line(start + gap * 2)}>
        {third}
      </motion.p>
    </section>
  );
}
