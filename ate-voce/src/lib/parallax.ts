/**
 * Paralaxe sutil (no máximo ~8 px). Fontes de movimento:
 *  • orientação do aparelho (Android direto; iOS só depois da permissão explícita)
 *  • ponteiro / toque arrastando — fallback em qualquer aparelho
 * Os valores ficam em motion values compartilhados: nada re-renderiza o React.
 */
import { motionValue, animate } from "motion/react";

export const tiltX = motionValue(0); // -1 … 1
export const tiltY = motionValue(0);

let enabled = false;
let usingOrientation = false;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

function ease(mv: typeof tiltX, to: number) {
  animate(mv, to, { type: "spring", stiffness: 60, damping: 18, mass: 1 });
}

function onPointer(e: PointerEvent) {
  if (usingOrientation) return;
  ease(tiltX, clamp((e.clientX / innerWidth) * 2 - 1));
  ease(tiltY, clamp((e.clientY / innerHeight) * 2 - 1));
}

function onPointerEnd(e: PointerEvent) {
  if (e.pointerType !== "mouse" && !usingOrientation) {
    ease(tiltX, 0);
    ease(tiltY, 0);
  }
}

let base: { b: number; g: number } | null = null;
function onOrientation(e: DeviceOrientationEvent) {
  if (e.beta == null || e.gamma == null) return;
  usingOrientation = true;
  if (!base) base = { b: e.beta, g: e.gamma };
  // acompanha devagar a posição em que a pessoa segura o aparelho
  base.b += (e.beta - base.b) * 0.01;
  base.g += (e.gamma - base.g) * 0.01;
  ease(tiltX, clamp((e.gamma - base.g) / 18));
  ease(tiltY, clamp((e.beta - base.b) / 18));
}

type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

export function needsOrientationPermission() {
  return typeof DeviceOrientationEvent !== "undefined" && typeof (DeviceOrientationEvent as IOSOrientation).requestPermission === "function";
}

let asked = false;
/** Chamado num gesto do usuário (toque no girassol). No iOS abre o pedido do sistema. */
export async function requestOrientation() {
  if (!enabled || asked || !needsOrientationPermission()) return;
  asked = true;
  try {
    const result = await (DeviceOrientationEvent as IOSOrientation).requestPermission!();
    if (result === "granted") addEventListener("deviceorientation", onOrientation);
  } catch {
    /* recusado: seguimos com o toque */
  }
}

export function startParallax() {
  if (enabled) return () => {};
  enabled = true;
  addEventListener("pointermove", onPointer, { passive: true });
  addEventListener("pointerup", onPointerEnd, { passive: true });
  addEventListener("pointercancel", onPointerEnd, { passive: true });
  if (typeof DeviceOrientationEvent !== "undefined" && !needsOrientationPermission()) {
    addEventListener("deviceorientation", onOrientation, { passive: true });
  }
  return () => {
    enabled = false;
    removeEventListener("pointermove", onPointer);
    removeEventListener("pointerup", onPointerEnd);
    removeEventListener("pointercancel", onPointerEnd);
    removeEventListener("deviceorientation", onOrientation);
  };
}
