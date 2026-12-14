/**
 * Prepara as fotos de “Nossas memórias” para publicação.
 *
 * Lê as fotos originais em memorias/fotos (que nunca são alteradas), cifra cada
 * arquivo inteiro com AES-GCM e grava o resultado em public/memorias/.
 * Os bytes cifrados são exatamente os da foto original: sem redimensionar,
 * recomprimir, cortar ou aplicar qualquer filtro.
 *
 * Uso:
 *   npm run memorias                       cifra fotos novas, remove as que saíram
 *   npm run memorias -- --palavra "..."    troca a palavra (cifra tudo de novo)
 *   node scripts/memorias.ts --auto        usado no build: sem originais, não faz nada
 *
 * A palavra fica em memorias/.palavra (fora do Git) ou na variável MEMORIAS_PALAVRA.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { createHmac, randomBytes, randomInt } from "node:crypto";
import sharp from "sharp";
import { ITERACOES, VERIFICADOR, normalizarPalavra } from "../src/memories/palavra.ts";

const raiz = resolve(import.meta.dirname, "..");
const pastaFotos = join(raiz, "memorias", "fotos");
const arquivoPalavra = join(raiz, "memorias", ".palavra");
const saida = join(raiz, "public", "memorias");
const arquivoManifesto = join(saida, "manifest.json");
const auto = process.argv.includes("--auto");
const iPalavra = process.argv.indexOf("--palavra");
const novaPalavra = iPalavra > -1 ? process.argv[iPalavra + 1] : undefined;

const TIPOS: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

type Entrada = { id: string; largura: number; altura: number; tipo: string };
type Manifesto = { versao: 1; iteracoes: number; sal: string; verificador: string; fotos: Entrada[] };

const subtle = globalThis.crypto.subtle;
const ab = (u: Uint8Array) => u as Uint8Array<ArrayBuffer>;
const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

const fotos = existsSync(pastaFotos)
  ? readdirSync(pastaFotos)
      .filter((f) => TIPOS[extname(f).toLowerCase()])
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }))
  : [];

if (!fotos.length) {
  if (auto) {
    console.log("memórias: nenhuma foto original nesta máquina; public/memorias fica como está.");
    process.exit(0);
  }
  console.error(`Coloque as fotos em ${pastaFotos} e rode de novo.`);
  process.exit(1);
}

/** Palavras fáceis de digitar no celular (sem acento) para a palavra gerada. */
const VOCABULARIO =
  "girassol mare abraco manha estrela aviao saudade verao janela cafe bilhete varanda jardim semente lua ninho farol brisa canela areia concha cometa ponte viagem sorriso domingo pipoca biscoito colina neblina trilha mapa bussola carta pedra rio nuvem chuva ilha cachoeira limao mel amora cereja pinheiro orvalho aurora poente lago montanha caderno lapis vela tapete coberta travesseiro cobertor jasmim lavanda pitanga goiaba caju sereno".split(
    " ",
  );

function gerarPalavra() {
  const palavras = Array.from({ length: 4 }, () => VOCABULARIO[randomInt(VOCABULARIO.length)]);
  return `${palavras.join(" ")} ${randomInt(10, 100)}`;
}

let palavra =
  novaPalavra ??
  process.env.MEMORIAS_PALAVRA ??
  (existsSync(arquivoPalavra) ? readFileSync(arquivoPalavra, "utf8").trim() : "");
const gerada = !palavra;
if (gerada) palavra = gerarPalavra();
if (gerada || novaPalavra) writeFileSync(arquivoPalavra, palavra + "\n");

async function derivar(sal: Uint8Array) {
  const base = await subtle.importKey("raw", new TextEncoder().encode(normalizarPalavra(palavra)), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: ab(sal), iterations: ITERACOES }, base, 256));
}

async function cifrar(chave: CryptoKey, dados: Uint8Array) {
  const iv = randomBytes(12);
  const cifrado = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, chave, ab(dados)));
  return Buffer.concat([iv, cifrado]);
}

async function confere(chave: CryptoKey, verificador: string) {
  try {
    const buf = Buffer.from(verificador, "base64");
    const claro = await subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, chave, buf.subarray(12));
    return new TextDecoder().decode(claro) === VERIFICADOR;
  } catch {
    return false;
  }
}

mkdirSync(saida, { recursive: true });
const anterior: Manifesto | null = existsSync(arquivoManifesto) ? JSON.parse(readFileSync(arquivoManifesto, "utf8")) : null;

// mesma palavra de antes? então reaproveita o sal e as fotos já cifradas
let sal = randomBytes(16) as Uint8Array;
let bruta = await derivar(sal);
let chave = await subtle.importKey("raw", bruta, "AES-GCM", false, ["encrypt", "decrypt"]);
let reaproveita = false;
if (anterior && anterior.iteracoes === ITERACOES) {
  const salAnterior = new Uint8Array(Buffer.from(anterior.sal, "base64"));
  const brutaAnterior = await derivar(salAnterior);
  const chaveAnterior = await subtle.importKey("raw", brutaAnterior, "AES-GCM", false, ["encrypt", "decrypt"]);
  if (await confere(chaveAnterior, anterior.verificador)) {
    sal = salAnterior;
    bruta = brutaAnterior;
    chave = chaveAnterior;
    reaproveita = true;
  }
}

const jaCifradas = new Map((reaproveita ? anterior!.fotos : []).map((f) => [f.id, f]));
const entradas: Entrada[] = [];
let novas = 0;
let totalBytes = 0;

for (const nome of fotos) {
  const dados = new Uint8Array(readFileSync(join(pastaFotos, nome)));
  totalBytes += dados.length;
  // identificador estável e opaco: só quem tem a chave consegue relacionar com a foto
  const id = createHmac("sha256", bruta).update(dados).digest("hex").slice(0, 20);
  const destino = join(saida, `${id}.bin`);
  const conhecida = jaCifradas.get(id);
  if (conhecida && existsSync(destino)) {
    entradas.push(conhecida);
    continue;
  }
  const meta = await sharp(dados).metadata();
  let largura = meta.width ?? 1;
  let altura = meta.height ?? 1;
  // o navegador gira a foto conforme o EXIF; as medidas acompanham
  if ((meta.orientation ?? 1) >= 5) [largura, altura] = [altura, largura];
  writeFileSync(destino, await cifrar(chave, dados));
  entradas.push({ id, largura, altura, tipo: TIPOS[extname(nome).toLowerCase()] });
  novas++;
}

if (entradas.length !== new Set(entradas.map((e) => e.id)).size) {
  console.error("memórias: há fotos repetidas (o mesmo arquivo duas vezes). Remova as cópias e rode de novo.");
  process.exit(1);
}

// remove cifrados de fotos que saíram da pasta
const usados = new Set(entradas.map((e) => `${e.id}.bin`));
let removidas = 0;
for (const arquivo of readdirSync(saida)) {
  if (arquivo.endsWith(".bin") && !usados.has(arquivo)) {
    unlinkSync(join(saida, arquivo));
    removidas++;
  }
}

const manifesto: Manifesto = {
  versao: 1,
  iteracoes: ITERACOES,
  sal: b64(sal),
  verificador: reaproveita ? anterior!.verificador : b64(await cifrar(chave, new TextEncoder().encode(VERIFICADOR))),
  fotos: entradas,
};
writeFileSync(arquivoManifesto, JSON.stringify(manifesto, null, 2) + "\n");

console.log(
  `memórias: ${entradas.length} fotos (${(totalBytes / 1024 / 1024).toFixed(1)} MB) — ${novas} cifradas agora, ${removidas} removidas.`,
);
if (gerada) {
  console.log(`memórias: palavra gerada e guardada em memorias/.palavra → “${palavra}”`);
}
