import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Gera o service worker no build com a lista exata de arquivos emitidos.
 * Assim tudo fica disponível offline logo depois do primeiro carregamento.
 */
function serviceWorker(): Plugin {
  return {
    name: "ate-voce-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const publicFiles = [
        "./",
        "./index.html",
        "./manifest.webmanifest",
        "./icons/icon-192.png",
        "./icons/icon-512.png",
        "./icons/icon-maskable-512.png",
        "./icons/apple-touch-icon.png",
        "./icons/favicon.svg",
      ];
      const emitted = Object.keys(bundle)
        // .woff é só reserva para navegadores antigos; fica fora do pré-cache
        .filter((file) => !file.endsWith(".map") && !file.endsWith(".woff"))
        .map((file) => `./${file}`);
      const files = Array.from(new Set([...publicFiles, ...emitted]));
      const template = readFileSync(resolve(import.meta.dirname, "src/sw-template.js"), "utf8");
      const version = createHash("sha256").update(files.join("|") + template).digest("hex").slice(0, 10);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template
          .replace("__CACHE_VERSION__", version)
          .replace("__PRECACHE__", JSON.stringify(files, null, 2)),
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: {
    target: "es2020",
    assetsInlineLimit: 0,
  },
  server: { host: true },
});
