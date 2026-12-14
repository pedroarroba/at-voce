/**
 * A tela principal fica coberta enquanto a mesa de memórias está aberta.
 * Animações decorativas escutam isto para pausar e economizar bateria.
 */
let covered = false;
const EVENT = "ate-voce:cena";

export const isSceneCovered = () => covered;

export function setSceneCovered(value: boolean) {
  if (covered === value) return;
  covered = value;
  window.dispatchEvent(new Event(EVENT));
}

export function onSceneChange(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
