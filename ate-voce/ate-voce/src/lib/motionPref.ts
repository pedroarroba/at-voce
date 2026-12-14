/**
 * Preferência de movimento. Respeita “reduzir movimento” do sistema.
 * Para testes: ?movimento=forcar ignora a preferência (útil em navegadores de QA).
 */
import { useReducedMotion } from "motion/react";

export const forceMotion = new URLSearchParams(location.search).get("movimento") === "forcar";

export function useCalmMotion() {
  const reduced = useReducedMotion();
  return forceMotion ? false : !!reduced;
}
