import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useCalmMotion } from "../lib/motionPref.ts";
import { config } from "../config.ts";
import { headBack, headCenter, headFront } from "../art/sunflower.ts";
import { blobPath, svg, washFilter } from "../art/watercolor.ts";
import { haptic } from "../lib/intro.ts";
import { Painted } from "./Painted.tsx";

const paperSpring = { type: "spring", stiffness: 210, damping: 26, mass: 0.9 } as const;

/** O botão discreto: um envelopinho que se abre na carta (transição de layout compartilhada). */
export function LetterButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  return (
    <motion.button
      type="button"
      className="letter-button"
      onClick={() => {
        haptic(8);
        onOpen();
      }}
      aria-haspopup="dialog"
      aria-expanded={open}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
    >
      <span className="envelope" aria-hidden="true">
        {!open && <motion.span layoutId="carta-papel" className="envelope-paper" transition={paperSpring} />}
        <svg viewBox="0 0 30 22" className="envelope-lines">
          <path d="M2.2,3.4 L15,12.6 L27.8,3.2" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="15" cy="12.4" r="2.6" fill="#F6C445" />
          <circle cx="15" cy="12.4" r="1" fill="#8A5A1E" />
        </svg>
      </span>
      <span className="letter-button-text">{config.textos.botaoCarta}</span>
    </motion.button>
  );
}

export function LetterDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const reduced = useCalmMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const corner = useMemo(() => {
    const flower = svg(
      "0 0 400 400",
      {
        defs: headBack("cb", 7).defs + headFront("cf", 13).defs + headCenter("cc", 3).defs,
        body: headBack("cb", 7).body + headFront("cf", 13).body + headCenter("cc", 3).body,
      },
      'width="100%" height="100%" aria-hidden="true"',
    );
    const wash = svg(
      "0 0 300 200",
      {
        defs: washFilter("lw", 9, 22, 0.012),
        body: `<g filter="url(#lw)">
          <path d="${blobPath(210, 70, 110, 70, 3, 0.3)}" fill="#A8D5F2" opacity="0.42"/>
          <path d="${blobPath(250, 50, 60, 40, 17, 0.35)}" fill="#A8D5F2" opacity="0.3"/>
          <path d="${blobPath(90, 170, 90, 40, 29, 0.35)}" fill="#FFF0B8" opacity="0.6"/>
        </g>`,
      },
      'width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true"',
    );
    return { flower, wash };
  }, []);

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement;
    const t = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        // foco preso dentro da carta
        const items = dialogRef.current?.querySelectorAll<HTMLElement>("button, [tabindex='0']");
        if (!items?.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("no-scroll");
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("no-scroll");
      returnFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const lines = [config.carta.saudacao, ...config.carta.paragrafos, config.carta.assinatura];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="carta"
          className="letter-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, delay: 0.1 } }}
          transition={{ duration: 0.35 }}
          onClick={onClose}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Carta para ${config.nomes.ela}`}
            className="letter-frame"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.article
              layoutId={reduced ? undefined : "carta-papel"}
              className="letter-paper"
              transition={paperSpring}
              initial={reduced ? { opacity: 0 } : undefined}
              animate={reduced ? { opacity: 1 } : undefined}
              exit={reduced ? { opacity: 0 } : undefined}
            >
              <motion.div
                className="letter-inner"
                initial={{ opacity: 0, rotateX: reduced ? 0 : -14, y: reduced ? 0 : 10 }}
                animate={{ opacity: 1, rotateX: 0, y: 0, transition: { ...paperSpring, delay: 0.12 } }}
                exit={{ opacity: 0, y: reduced ? 0 : 6, transition: { duration: 0.16 } }}
              >
                <div className="letter-wash">
                  <Painted svg={corner.wash} quality={0.8} />
                </div>
                <div className="letter-fold" aria-hidden="true" />
                <button ref={closeRef} type="button" className="letter-close" onClick={onClose}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.4,3.2 C6,6 9.6,9.8 12.7,12.8 M12.6,3.3 C9.8,6.1 6.3,9.6 3.3,12.7" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                  </svg>
                  <span>Fechar carta</span>
                </button>
                <div className="letter-text">
                  {lines.map((line, i) => (
                    <motion.p
                      key={i}
                      className={i === lines.length - 1 ? "letter-sign" : undefined}
                      initial={{ opacity: 0, y: reduced ? 0 : 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 + i * 0.12, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {line.split("\n").map((part, j) => (
                        <span key={j} className="letter-line">
                          {part}
                        </span>
                      ))}
                    </motion.p>
                  ))}
                </div>
                <div className="letter-flower">
                  <Painted svg={corner.flower} pad={0.12} />
                </div>
              </motion.div>
            </motion.article>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
