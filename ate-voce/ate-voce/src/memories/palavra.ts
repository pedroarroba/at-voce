/**
 * Regras compartilhadas entre o navegador e o script que cifra as fotos
 * (scripts/memorias.ts). Precisam ser idênticas dos dois lados.
 */
export const ITERACOES = 310000;
export const VERIFICADOR = "ate-voce";

/** “Girassol  Azul” e “girassol azul” são a mesma palavra: sem acentos, minúsculas, espaços simples. */
export function normalizarPalavra(palavra: string) {
  return palavra
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
