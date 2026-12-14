/**
 * Relógio do app: um único timer alinhado à virada de cada segundo,
 * recalculado ao abrir, ao voltar o foco, ao mudar a visibilidade,
 * ao acordar o aparelho e ao retomar o app. Pausa quando a aba está oculta.
 *
 * Para testes: ?simular=2027-08-22T23:59:50 (horário de Brasília) adianta o
 * relógio do app sem gravar nada. ?reiniciar limpa o estado salvo.
 */
import { useSyncExternalStore } from "react";
import { DateTime } from "luxon";
import { config } from "../config.ts";
import { targetMs } from "./countdown.ts";

const params = new URLSearchParams(location.search);
const simParam = params.get("simular");
let offset = 0;
if (simParam) {
  const sim = DateTime.fromISO(simParam, { zone: config.chegada.fuso });
  if (sim.isValid) offset = sim.toMillis() - Date.now();
}
export const simulating = offset !== 0;

const REUNION_KEY = "ate-voce:reencontro";
const FIRST_VISIT_KEY = "ate-voce:primeira-visita";

if (params.has("reiniciar")) {
  try {
    localStorage.removeItem(REUNION_KEY);
  } catch {
    /* armazenamento indisponível */
  }
}

export const now = () => Date.now() + offset;

function storedReunion() {
  if (simulating) return false;
  try {
    return localStorage.getItem(REUNION_KEY) === "1";
  } catch {
    return false;
  }
}

let reunitedPersisted = storedReunion();

export function isReunited(ms = now()) {
  if (reunitedPersisted) return true;
  if (ms >= targetMs) {
    if (!simulating) {
      try {
        localStorage.setItem(REUNION_KEY, "1");
      } catch {
        /* sem armazenamento: o estado ainda vale nesta sessão */
      }
    }
    reunitedPersisted = true;
    return true;
  }
  return false;
}

/** Data em que a espera começou (para a posição do avião na rota). */
export function waitStartMs() {
  if (config.inicioDaEspera) {
    const d = DateTime.fromISO(config.inicioDaEspera, { zone: config.chegada.fuso });
    if (d.isValid) return d.toMillis();
  }
  try {
    const saved = Number(localStorage.getItem(FIRST_VISIT_KEY));
    if (saved > 0) return saved;
    const first = now();
    if (!simulating) localStorage.setItem(FIRST_VISIT_KEY, String(first));
    return first;
  } catch {
    return now();
  }
}

/* ── store de segundos ─────────────────────────────────────────────── */

const listeners = new Set<() => void>();
let second = Math.floor(now() / 1000);
let timer: ReturnType<typeof setTimeout> | undefined;

function emit() {
  const s = Math.floor(now() / 1000);
  if (s !== second) {
    second = s;
    listeners.forEach((l) => l());
  }
}

function schedule() {
  clearTimeout(timer);
  if (document.visibilityState === "hidden") return;
  const delay = 1000 - (now() % 1000) + 4;
  timer = setTimeout(() => {
    emit();
    schedule();
  }, delay);
}

function resync() {
  emit();
  schedule();
}

let started = false;
function start() {
  if (started) return;
  started = true;
  document.addEventListener("visibilitychange", resync);
  window.addEventListener("focus", resync);
  window.addEventListener("pageshow", resync);
  window.addEventListener("online", resync);
  document.addEventListener("resume", resync); // Page Lifecycle (Android)
  resync();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

const getSecond = () => second;

/** Re-renderiza a cada segundo. Use só nos componentes que mostram os números. */
export function useSecond() {
  return useSyncExternalStore(subscribe, getSecond, getSecond);
}

/** Re-renderiza apenas quando a espera termina. */
export function useReunited() {
  return useSyncExternalStore(
    subscribe,
    () => isReunited(),
    () => false,
  );
}
