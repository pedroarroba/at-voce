/**
 * Gera os ícones do PWA a partir da mesma pintura usada no app.
 *   node scripts/generate-icons.ts
 */
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { iconSvg } from "../src/art/sunflower.ts";

const out = resolve(import.meta.dirname, "../public/icons");
mkdirSync(out, { recursive: true });

const regular = Buffer.from(iconSvg(false));
const maskable = Buffer.from(iconSvg(true));

const jobs: [Buffer, number, string][] = [
  [regular, 512, "icon-512.png"],
  [regular, 192, "icon-192.png"],
  [regular, 180, "apple-touch-icon.png"],
  [maskable, 512, "icon-maskable-512.png"],
];

for (const [source, size, name] of jobs) {
  await sharp(source, { density: 72 }).resize(size, size).png({ compressionLevel: 9 }).toFile(resolve(out, name));
  console.log("ok", name);
}

// Favicon vetorial leve (sem filtros pesados) para abas de navegador.
writeFileSync(
  resolve(out, "favicon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="#FFFEFA"/>` +
    Array.from({ length: 16 }, (_, i) => `<ellipse cx="32" cy="14" rx="4.2" ry="11" fill="${i % 2 ? "#F6C445" : "#E9AE35"}" transform="rotate(${i * 22.5} 32 32)"/>`).join("") +
    `<circle cx="32" cy="32" r="10" fill="#4A2C12"/><circle cx="32" cy="32" r="6" fill="#2A1A0D"/></svg>`,
);
console.log("ok favicon.svg");
