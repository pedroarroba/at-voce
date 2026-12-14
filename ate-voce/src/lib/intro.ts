/**
 * A abertura completa acontece uma vez por sessão. Voltar de outro app não
 * remonta nada; recarregar na mesma sessão mostra só um fade curto.
 */
const KEY = "ate-voce:abertura";

export const playIntro = (() => {
  try {
    const seen = sessionStorage.getItem(KEY) === "1";
    sessionStorage.setItem(KEY, "1");
    return !seen;
  } catch {
    return true;
  }
})();

/** Atraso (s) de cada etapa da abertura — total ≈ 1,8 s. */
export const beat = playIntro
  ? { wash: 0, flower: 0.25, headline: 0.7, countdown: 0.9, route: 1.15 }
  : { wash: 0, flower: 0, headline: 0.05, countdown: 0.1, route: 0.1 };

export const haptic = (ms = 8) => {
  try {
    // o navegador só permite vibrar depois de um toque da pessoa
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (activation && !activation.hasBeenActive) return;
    navigator.vibrate?.(ms);
  } catch {
    /* sem vibração */
  }
};
