import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "@fontsource/caveat/latin-500.css";
import "./index.css";
import App from "./App.tsx";
import { applyTheme } from "./lib/theme.ts";

// cores certas antes do primeiro quadro (sem piscar branco à noite)
applyTheme();
requestAnimationFrame(() => setTimeout(() => document.documentElement.classList.add("theme-ready"), 200));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// tela de abertura estática some assim que o app assume
const splash = document.getElementById("splash");
if (splash) {
  splash.style.opacity = "0";
  setTimeout(() => splash.remove(), 500);
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* sem offline neste navegador */
    });
  });
}
