# Até Você

Contagem regressiva até 23 de agosto de 2027, quando a Gabi volta de Nova York.
React + TypeScript + Vite + Tailwind + Motion + Luxon, instalável como PWA e funcionando offline.

## Rodar

```
npm install
npm run dev        # desenvolvimento
npm run build      # checa tipos e gera dist/ (com o service worker)
npm run preview    # serve dist/ para testar PWA e offline
npm test           # verificações da contagem, datas e fusos
npm run icons      # repinta os ícones a partir da aquarela do girassol
```

Para publicar, envie a pasta `dist/` para qualquer hospedagem estática com HTTPS
(Netlify, Vercel, GitHub Pages, Cloudflare Pages). No iPhone/iPad: Safari → Compartilhar →
“Adicionar à Tela de Início”. No Android: menu do Chrome → “Instalar app”.

## O que editar

Tudo fica em [`src/config.ts`](src/config.ts):

- `chegada` — data, hora e fuso do reencontro. Quando souber o horário do voo, mude `hora`/`minuto`.
  O fuso é IANA (`America/Sao_Paulo`); horário de verão é resolvido pelo Luxon.
- `inicioDaEspera` — data em que a espera começou (move o aviãozinho na rota). Vazio = primeira abertura.
- `textos` — manchete, frase de apoio, botão da carta e as três frases do reencontro.
- `carta` — saudação, parágrafos (use `\n` para quebrar linha) e assinatura.

## Como funciona

- **Contagem**: sempre `instante-alvo − agora` (nunca um contador decrementado). Recalcula a cada
  segundo e ao abrir, focar, voltar a aba, acordar o aparelho e retomar o app. Pausa quando oculto.
- **Girassol**: pintado em SVG com filtros de aquarela (bordas irregulares, pigmento escorrendo,
  borda seca mais escura, granulação de papel), em camadas independentes — pétalas de trás, da frente,
  miolo em filotaxia áurea, caule e folhas. Cada camada é rasterizada uma vez e só recebe transformações;
  o vento é uma simulação de molas com rajadas e calmarias.
- **Luz do dia**: manhã, tarde e pôr do sol se misturam pela hora local; a noite troca para azul profundo
  com estrelas pintadas.
- **Reencontro**: ao chegar a zero a contagem some, o girassol desabrocha, pétalas atravessam a tela,
  o avião completa a rota e as três frases aparecem. O estado fica salvo; a contagem não volta.

## Parâmetros de teste (não gravam nada)

| URL | Efeito |
| --- | --- |
| `?simular=2027-08-22T23:59:50` | adianta o relógio do app (horário de Brasília) para ver o reencontro |
| `?hora=21.5` | força a luz do dia (0–24) |
| `?movimento=forcar` | ignora “reduzir movimento” do sistema |
| `?reiniciar` | apaga o estado salvo de reencontro |

## Nossas memórias (fotos)

As fotos originais ficam em `memorias/fotos/` e **nunca vão para o GitHub** (estão no `.gitignore`).
No build, cada foto é cifrada (AES-GCM) e só a versão cifrada vai para `public/memorias/`.
Sem a palavra, o site público não mostra nada.

- **Adicionar fotos:** coloque os arquivos (JPG, PNG, WebP, AVIF) em `memorias/fotos/` e rode `npm run memorias`.
  A ordem segue o nome do arquivo. Os originais nunca são alterados.
- **Trocar a palavra:** `npm run memorias -- --palavra "nova palavra"`. Ela fica guardada em `memorias/.palavra`, que também não vai para o GitHub.
- **Abrir sem digitar:** compartilhe `https://SEU-SITE/#palavra=sua%20palavra`. A parte depois do `#` não sai do aparelho, e o app a apaga da barra de endereço.
- **Conferir:** `npm test` confirma que cada original aparece exatamente uma vez e idêntico byte a byte.

Depois de mudar as fotos, envie `public/memorias/` junto com o resto do projeto.
