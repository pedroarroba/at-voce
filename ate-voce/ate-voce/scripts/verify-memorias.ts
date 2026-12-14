/**
 * Confere as memórias publicadas: cada foto original aparece exatamente uma vez
 * e, decifrada, é idêntica byte a byte ao arquivo original.
 * Sem as originais nesta máquina (ex.: no servidor de build), só confere o manifesto.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { ITERACOES, VERIFICADOR, normalizarPalavra } from "../src/memories/palavra.ts";

const raiz = resolve(import.meta.dirname, "..");
const pastaFotos = join(raiz, "memorias", "fotos");
const saida = join(raiz, "public", "memorias");
const subtle = globalThis.crypto.subtle;
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

let falhas = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "ok  " : "FALHA"} ${msg}`);
  if (!cond) falhas++;
};

const arquivoManifesto = join(saida, "manifest.json");
if (!existsSync(arquivoManifesto)) {
  console.log("memórias: sem manifest.json — nada a conferir.");
  process.exit(0);
}
const manifesto = JSON.parse(readFileSync(arquivoManifesto, "utf8")) as {
  iteracoes: number;
  sal: string;
  verificador: string;
  fotos: { id: string; largura: number; altura: number; tipo: string }[];
};
const ids = manifesto.fotos.map((f) => f.id);
ok(new Set(ids).size === ids.length, `manifesto sem repetições (${ids.length} fotos)`);
ok(ids.every((id) => existsSync(join(saida, `${id}.bin`))), "todo item do manifesto tem seu arquivo cifrado");
const sobras = readdirSync(saida).filter((f) => f.endsWith(".bin") && !ids.includes(f.slice(0, -4)));
ok(sobras.length === 0, "nenhum arquivo cifrado sobrando");
ok(manifesto.iteracoes === ITERACOES, "parâmetros de derivação conferem");

const originais = existsSync(pastaFotos)
  ? readdirSync(pastaFotos).filter((f) => /\.(jpe?g|png|webp|gif|avif)$/i.test(extname(f)))
  : [];
const palavraArquivo = join(raiz, "memorias", ".palavra");
const palavra = process.env.MEMORIAS_PALAVRA ?? (existsSync(palavraArquivo) ? readFileSync(palavraArquivo, "utf8").trim() : "");

if (!originais.length || !palavra) {
  console.log("memórias: originais ou palavra ausentes nesta máquina — conferência byte a byte pulada.");
} else {
  const base = await subtle.importKey("raw", new TextEncoder().encode(normalizarPalavra(palavra)), "PBKDF2", false, ["deriveBits"]);
  const bruta = await subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: Buffer.from(manifesto.sal, "base64"), iterations: manifesto.iteracoes },
    base,
    256,
  );
  const chave = await subtle.importKey("raw", bruta, "AES-GCM", false, ["decrypt"]);
  const abrir = async (buf: Buffer) =>
    new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) as Uint8Array<ArrayBuffer> }, chave, buf.subarray(12) as Uint8Array<ArrayBuffer>));

  const verif = new TextDecoder().decode(await abrir(Buffer.from(manifesto.verificador, "base64")));
  ok(verif === VERIFICADOR, "a palavra abre o cofre");

  const esperadas = new Map(originais.map((f) => [sha(new Uint8Array(readFileSync(join(pastaFotos, f)))), f]));
  const vistas = new Set<string>();
  let identicas = 0;
  for (const id of ids) {
    const claro = await abrir(readFileSync(join(saida, `${id}.bin`)));
    const h = sha(claro);
    if (esperadas.has(h) && !vistas.has(h)) identicas++;
    vistas.add(h);
  }
  ok(originais.length === ids.length, `mesma quantidade de fotos (${originais.length} originais, ${ids.length} publicadas)`);
  ok(identicas === originais.length, `cada original aparece exatamente uma vez, idêntica byte a byte (${identicas}/${originais.length})`);
}

if (falhas) {
  console.error(`\n${falhas} conferência(s) falharam.`);
  process.exit(1);
}
console.log("\nmemórias conferidas.");
