/**
 * Verificações do motor da contagem:  node scripts/verify-countdown.ts
 */
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { remainingAt, targetMs, targetLong, targetShort, describe } from "../src/lib/countdown.ts";
import { paletteAt, isNightHour } from "../src/lib/theme.ts";

let n = 0;
const ok = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log("✓", name);
};

ok("alvo é 23/08/2027 00:00:00 em São Paulo = 03:00:00 UTC", () => {
  assert.equal(new Date(targetMs).toISOString(), "2027-08-23T03:00:00.000Z");
});

ok("mesmo instante visto de Nova York (EDT) é 22/08 23:00", () => {
  const ny = DateTime.fromMillis(targetMs, { zone: "America/New_York" });
  assert.equal(ny.toFormat("yyyy-LL-dd HH:mm"), "2027-08-22 23:00");
});

ok("restante independe do fuso de quem olha", () => {
  const instant = DateTime.fromISO("2026-12-14T10:00:00", { zone: "America/New_York" }).toMillis();
  const sameInstantInBrazil = DateTime.fromMillis(instant, { zone: "America/Sao_Paulo" }).toMillis();
  assert.deepEqual(remainingAt(instant), remainingAt(sameInstantInBrazil));
});

ok("atravessa o horário de verão de NY (mar e nov) sem erro de 1 h", () => {
  // 1 dia exato antes do alvo
  const r = remainingAt(targetMs - 86_400_000);
  assert.deepEqual([r.days, r.hours, r.minutes, r.seconds], [1, 0, 0, 0]);
  // de 14/12/2026 15:00 BRT: 251 dias e 9 h
  const from = DateTime.fromISO("2026-12-14T15:00:00", { zone: "America/Sao_Paulo" }).toMillis();
  const r2 = remainingAt(from);
  assert.equal(r2.days, 251);
  assert.equal(r2.hours, 9);
});

ok("decomposição de dias/horas/minutos/segundos", () => {
  const ms = ((3 * 24 + 4) * 3600 + 5 * 60 + 6) * 1000;
  const r = remainingAt(targetMs - ms);
  assert.deepEqual([r.days, r.hours, r.minutes, r.seconds], [3, 4, 5, 6]);
});

ok("fração de segundo arredonda para cima (0 só na chegada)", () => {
  assert.equal(remainingAt(targetMs - 300).seconds, 1);
  assert.equal(remainingAt(targetMs - 300).done, false);
  assert.equal(remainingAt(targetMs).done, true);
});

ok("nunca negativo depois da data", () => {
  const r = remainingAt(targetMs + 9_999_999);
  assert.deepEqual([r.days, r.hours, r.minutes, r.seconds, r.done], [0, 0, 0, 0, true]);
});

ok("textos de data em pt-BR", () => {
  assert.equal(targetLong, "23 de agosto de 2027");
  assert.equal(targetShort, "23 AGO 2027");
  assert.match(describe(remainingAt(targetMs - 61_000)), /^Faltam 0 dias, 0 horas, 1 minuto e 1 segundo/);
});

ok("paleta: noite escura com tinta clara; dia claro com tinta escura", () => {
  assert.equal(isNightHour(22), true);
  assert.equal(paletteAt(22).ink, "#FFFEFA");
  for (const h of [6, 9, 13, 17, 19.5]) assert.equal(paletteAt(h).ink.toUpperCase(), "#17365D");
});

console.log(`\n${n} verificações passaram.`);
