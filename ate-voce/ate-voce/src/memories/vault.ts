/**
 * O cofre das fotos. As originais são publicadas cifradas (AES-GCM) e só abrem
 * com a nossa palavra; a chave derivada fica guardada apenas neste aparelho.
 * Os bytes decifrados são exatamente os da foto original — nada é recomprimido,
 * cortado ou filtrado. Nenhuma foto sai do aparelho para outro serviço.
 */
import { useSyncExternalStore } from "react";
import { ITERACOES, VERIFICADOR, normalizarPalavra } from "./palavra.ts";

type Entrada = { id: string; largura: number; altura: number; tipo: string };
type Manifesto = { versao: number; iteracoes: number; sal: string; verificador: string; fotos: Entrada[] };

export type Photo = { id: string; index: number; w: number; h: number; url: string | null; failed?: boolean };
export type VaultStatus = "checking" | "absent" | "locked" | "ready";
type State = { status: VaultStatus; photos: Photo[] };

const BASE = `${import.meta.env.BASE_URL}memorias/`;
const CHAVE = "ate-voce:memorias-chave";

/** Só em desenvolvimento: ?fotos=N limita (ou simula, com cartões de TESTE) a quantidade de fotos. */
const quantidadeTeste = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get("fotos")) || 0 : 0;

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

let state: State = { status: "checking", photos: [] };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useVault = () => useSyncExternalStore(subscribe, () => state);
export const vaultState = () => state;

let manifesto: Promise<Manifesto | null> | undefined;
function loadManifest() {
  manifesto ??= fetch(`${BASE}manifest.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? (r.json() as Promise<Manifesto>) : null))
    .then((m) => (m && Array.isArray(m.fotos) && m.fotos.length ? m : null))
    .catch(() => null);
  return manifesto;
}

let key: CryptoKey | null = null;
let entries: Entrada[] = [];

const importAes = (raw: Uint8Array) => crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["decrypt"]);

async function opens(k: CryptoKey, m: Manifesto) {
  try {
    const buf = fromB64(m.verificador);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, k, buf.subarray(12));
    return new TextDecoder().decode(plain) === VERIFICADOR;
  } catch {
    return false;
  }
}

let initialized = false;
export async function initVault() {
  if (initialized) return;
  initialized = true;
  const m = await loadManifest();

  if (quantidadeTeste && (!m || quantidadeTeste > m.fotos.length)) {
    set({ status: "ready", photos: await testCards(quantidadeTeste) });
    return;
  }
  if (!m || !globalThis.crypto?.subtle) {
    set({ status: "absent" });
    return;
  }
  entries = quantidadeTeste ? m.fotos.slice(0, quantidadeTeste) : m.fotos;
  set({ photos: entries.map((e, index) => ({ id: e.id, index, w: e.largura, h: e.altura, url: null })) });

  // a palavra pode vir no link (#palavra=…): o trecho depois do # nunca vai ao servidor
  const fromLink = new URLSearchParams(location.hash.slice(1)).get("palavra");
  if (fromLink) {
    history.replaceState(null, "", location.pathname + location.search);
    if (await unlock(fromLink)) return;
  }
  try {
    const saved = localStorage.getItem(CHAVE);
    if (saved) {
      const [sal, raw] = saved.split(".");
      if (sal === m.sal) {
        const k = await importAes(fromB64(raw));
        if (await opens(k, m)) {
          key = k;
          set({ status: "ready" });
          return;
        }
      }
    }
  } catch {
    /* chave guardada inválida: pede a palavra de novo */
  }
  set({ status: "locked" });
}

/** Tenta abrir o cofre com a palavra. Guarda a chave neste aparelho se der certo. */
export async function unlock(palavra: string) {
  const m = await loadManifest();
  if (!m || !normalizarPalavra(palavra)) return false;
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalizarPalavra(palavra)), "PBKDF2", false, [
    "deriveBits",
  ]);
  const raw = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: fromB64(m.sal) as BufferSource, iterations: m.iteracoes || ITERACOES },
      base,
      256,
    ),
  );
  const k = await importAes(raw);
  if (!(await opens(k, m))) return false;
  key = k;
  try {
    localStorage.setItem(CHAVE, `${m.sal}.${toB64(raw)}`);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  set({ status: "ready" });
  return true;
}

function update(index: number, patch: Partial<Photo>) {
  const photos = state.photos.slice();
  photos[index] = { ...photos[index], ...patch };
  set({ photos });
}

let started = false;
/** Busca e decifra as fotos (4 por vez, na ordem). Pode ser chamada várias vezes. */
export function preparePhotos() {
  if (started || !key || !entries.length) return;
  started = true;
  let next = 0;
  const worker = async () => {
    while (next < entries.length) {
      const i = next++;
      const e = entries[i];
      try {
        const res = await fetch(`${BASE}${e.id}.bin`);
        if (!res.ok) throw new Error(String(res.status));
        const buf = new Uint8Array(await res.arrayBuffer());
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, key!, buf.subarray(12));
        update(i, { url: URL.createObjectURL(new Blob([plain], { type: e.tipo })) });
      } catch {
        update(i, { failed: true });
      }
    }
  };
  for (let w = 0; w < 4; w++) void worker();
}

/** Cartões de teste (só no modo de desenvolvimento) para medir 1, 5, 10, 20, 50 fotos. Nunca vão para produção. */
async function testCards(n: number): Promise<Photo[]> {
  const shapes: [number, number][] = [
    [1600, 900],
    [1200, 1600],
    [900, 1600],
    [1600, 1200],
  ];
  const out: Photo[] = [];
  for (let i = 0; i < n; i++) {
    const [w, h] = shapes[i % shapes.length];
    const c = document.createElement("canvas");
    c.width = w / 4;
    c.height = h / 4;
    const g = c.getContext("2d")!;
    g.fillStyle = `hsl(${(i * 47) % 360} 30% 72%)`;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#17365D";
    g.font = "600 34px system-ui";
    g.textAlign = "center";
    g.fillText(`TESTE ${i + 1}`, c.width / 2, c.height / 2 + 12);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
    out.push({ id: `teste-${i}`, index: i, w, h, url: URL.createObjectURL(blob) });
  }
  return out;
}
