import { memo } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useCalmMotion } from "../lib/motionPref.ts";
import { describe, remainingAt } from "../lib/countdown.ts";
import { now, useSecond } from "../lib/clock.ts";
import { beat } from "../lib/intro.ts";

/** Um dígito que rola na vertical só quando muda. O “0” invisível fixa a largura. */
const RollingDigit = memo(function RollingDigit({ digit }: { digit: string }) {
  const reduced = useCalmMotion();
  return (
    <span className="digit">
      <span className="invisible">0</span>
      <AnimatePresence initial={false}>
        <motion.span
          key={digit}
          className="digit-face"
          initial={reduced ? { opacity: 0 } : { y: "-62%", opacity: 0, filter: "blur(2.5px)" }}
          animate={reduced ? { opacity: 1 } : { y: "0%", opacity: 1, filter: "blur(0px)" }}
          exit={reduced ? { opacity: 0 } : { y: "62%", opacity: 0, filter: "blur(2.5px)" }}
          transition={
            reduced
              ? { duration: 0.2 }
              : {
                  y: { type: "spring", duration: 0.34, bounce: 0.16 },
                  opacity: { duration: 0.22, ease: [0.33, 1, 0.68, 1] },
                  filter: { duration: 0.26, ease: [0.33, 1, 0.68, 1] },
                }
          }
        >
          {digit}
        </motion.span>
      </AnimatePresence>
    </span>
  );
});

function RollingNumber({ value, min = 2 }: { value: number; min?: number }) {
  const text = String(value).padStart(min, "0");
  // chave pela posição a partir da direita: as unidades nunca trocam de nó
  const digits = text.split("");
  return (
    <span className="number">
      {digits.map((d, i) => (
        <RollingDigit key={digits.length - i} digit={d} />
      ))}
    </span>
  );
}

const units = [
  { key: "days", one: "dia", many: "dias", min: 2 },
  { key: "hours", one: "hora", many: "horas", min: 2 },
  { key: "minutes", one: "minuto", many: "minutos", min: 2 },
  { key: "seconds", one: "segundo", many: "segundos", min: 2 },
] as const;

/** Traço vertical feito à mão, entre as unidades. */
function Separator({ seed }: { seed: number }) {
  const wobble = seed % 2 ? "M3,2 C4.2,18 2,34 3.4,52" : "M3,2 C1.8,20 4,36 2.6,52";
  return (
    <svg className="sep" viewBox="0 0 6 54" preserveAspectRatio="none" aria-hidden="true">
      <path d={wobble} fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Countdown() {
  useSecond();
  const r = remainingAt(now());
  return (
    <div className="countdown" role="timer" aria-label={describe(r)}>
      {units.map((u, i) => {
        const value = r[u.key];
        return (
          <motion.div
            key={u.key}
            className={`unit unit-${u.key}`}
            aria-hidden="true"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10, filter: "blur(4px)", transition: { duration: 0.7, delay: i * 0.09, ease: [0.4, 0, 1, 1] } }}
            transition={{ type: "spring", stiffness: 160, damping: 20, delay: beat.countdown + i * 0.08 }}
          >
            {i > 0 && <Separator seed={i} />}
            <RollingNumber value={value} min={u.min} />
            <span className="unit-label">{value === 1 ? u.one : u.many}</span>
          </motion.div>
        );
      })}
    </div>
  );
}
