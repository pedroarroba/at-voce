/**
 * Motor da contagem regressiva — funções puras, sem DOM, testáveis no Node.
 * O tempo restante é sempre (instante-alvo absoluto − agora). Nunca decrementamos
 * um contador guardado, então a contagem é a mesma em Nova York, no Brasil ou
 * em qualquer lugar com o relógio sincronizado.
 */
import { DateTime } from "luxon";
import { config } from "../config.ts";

const c = config.chegada;

export const target = DateTime.fromObject(
  { year: c.ano, month: c.mes, day: c.dia, hour: c.hora, minute: c.minuto, second: c.segundo },
  { zone: c.fuso },
);

if (!target.isValid) {
  throw new Error(`Data de chegada inválida em config.ts: ${target.invalidExplanation}`);
}

export const targetMs = target.toMillis();

export type Remaining = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Total de segundos restantes (arredondado para cima: 0 só quando chegou). */
  totalSeconds: number;
  done: boolean;
};

export function remainingAt(nowMs: number, goalMs = targetMs): Remaining {
  const totalSeconds = Math.max(0, Math.ceil((goalMs - nowMs) / 1000));
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor(totalSeconds / 3600) % 24,
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
    totalSeconds,
    done: totalSeconds === 0,
  };
}

/** “23 de agosto de 2027” */
export const targetLong = target.setLocale("pt-BR").toFormat("d 'de' MMMM 'de' yyyy");

/** “23 AGO 2027” */
export const targetShort = `${target.toFormat("dd")} ${target
  .setLocale("pt-BR")
  .toFormat("MMM")
  .replace(".", "")
  .toUpperCase()} ${target.toFormat("yyyy")}`;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Frase completa para leitores de tela. */
export function describe(r: Remaining) {
  if (r.done) return "A espera acabou.";
  const parts = [
    plural(r.days, "dia", "dias"),
    plural(r.hours, "hora", "horas"),
    plural(r.minutes, "minuto", "minutos"),
  ];
  return `Faltam ${parts.join(", ")} e ${plural(r.seconds, "segundo", "segundos")} para ${targetLong}.`;
}
