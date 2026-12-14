import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { unlock } from "../../memories/vault.ts";
import { haptic } from "../../lib/intro.ts";

/**
 * Bilhete que sai da câmera pedindo a nossa palavra. Aparece uma única vez por
 * aparelho: depois a chave fica guardada e a câmera abre direto.
 */
export function UnlockNote({ open, onUnlocked, onCancel }: { open: boolean; onUnlocked: () => void; onCancel: () => void }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "wrong">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValue("");
    setState("idle");
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onCancel]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || state === "busy") return;
    setState("busy");
    const ok = await unlock(value);
    if (ok) {
      haptic(12);
      onUnlocked();
    } else {
      haptic(30);
      setState("wrong");
      inputRef.current?.select();
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="note-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={onCancel}
        >
          <motion.form
            role="dialog"
            aria-modal="true"
            aria-labelledby="nota-titulo"
            className="note-paper"
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, rotate: -3, opacity: 0 }}
            animate={{ y: 0, rotate: -1.2, opacity: 1, x: state === "wrong" ? [0, -7, 6, -4, 2, 0] : 0 }}
            exit={{ y: 24, opacity: 0, transition: { duration: 0.2 } }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
          >
            <p id="nota-titulo" className="note-title">
              Só de nós dois.
            </p>
            <label className="note-label" htmlFor="nota-palavra">
              Qual é a nossa palavra?
            </label>
            <input
              ref={inputRef}
              id="nota-palavra"
              className="note-input"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (state === "wrong") setState("idle");
              }}
              aria-invalid={state === "wrong"}
              aria-describedby="nota-ajuda"
            />
            <p id="nota-ajuda" className="note-help" role="status">
              {state === "wrong" ? "Não é essa. Tenta de novo?" : state === "busy" ? "Abrindo…" : "Ela abre as nossas fotos neste aparelho."}
            </p>
            <div className="note-actions">
              <button type="button" className="note-cancel" onClick={onCancel}>
                Agora não
              </button>
              <button type="submit" className="note-submit" disabled={state === "busy"}>
                Abrir
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
