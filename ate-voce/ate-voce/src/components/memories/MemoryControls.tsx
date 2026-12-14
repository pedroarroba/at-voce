import { motion } from "motion/react";
import { setSoundOn, useSoundOn } from "../../lib/sound.ts";

const press = { whileTap: { scale: 0.93 }, transition: { type: "spring", stiffness: 520, damping: 24 } } as const;

/** Três controles escritos à mão sobre uma tira de papel — nada de barra de ferramentas. */
export function MemoryControls({
  visible,
  onScatter,
  onOrganize,
  onBack,
}: {
  visible: boolean;
  onScatter: () => void;
  onOrganize: () => void;
  onBack: () => void;
}) {
  return (
    <motion.nav
      className="table-controls"
      aria-label="Ações da mesa"
      initial={{ opacity: 0, y: 16, rotate: -1.4 }}
      animate={visible ? { opacity: 1, y: 0, rotate: -1.4 } : { opacity: 0, y: 16, rotate: -1.4 }}
      transition={{ type: "spring", stiffness: 220, damping: 24 }}
      style={{ pointerEvents: visible ? "auto" : "none" }}
    >
      <motion.button type="button" className="table-action" onClick={onBack} {...press}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9.5,6.5 L4.5,11.4 L9.6,16.2 M5,11.5 C10,11.2 15.5,11 19.6,13.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Voltar
      </motion.button>
      <motion.button type="button" className="table-action" onClick={onScatter} {...press}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="6" width="8" height="10" rx="0.8" transform="rotate(-14 7.5 11)" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <rect x="12" y="7.5" width="8" height="10" rx="0.8" transform="rotate(11 16 12.5)" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        Espalhar novamente
      </motion.button>
      <motion.button type="button" className="table-action" onClick={onOrganize} {...press}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4,4.6 h6.4 v6.4 h-6.4z M13.6,4.4 h6.4 v6.6 h-6.4z M4.2,13.4 h6.4 v6.4 h-6.4z M13.4,13.6 h6.6 v6.2 h-6.6z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
        Organizar
      </motion.button>
    </motion.nav>
  );
}

export function SoundToggle() {
  const on = useSoundOn();
  return (
    <motion.button
      type="button"
      className="table-sound"
      aria-pressed={on}
      aria-label={on ? "Silenciar sons" : "Ligar sons"}
      onClick={() => setSoundOn(!on)}
      {...press}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5,9.6 h3.2 l4.6,-3.8 v12.4 l-4.6,-3.8 h-3.2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        {on ? (
          <path d="M15.4,9.2 C16.6,10.6 16.6,13.4 15.4,14.8 M17.8,7 C20.2,9.6 20.2,14.4 17.8,17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        ) : (
          <path d="M15.4,9.6 l4.6,4.8 M20,9.6 l-4.6,4.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        )}
      </svg>
    </motion.button>
  );
}
