/**
 * Configuração central do “Até Você”.
 * Tudo o que pode mudar no futuro (data, hora, fuso, textos e a carta) mora aqui.
 */
export const config = {
  /** Momento do reencontro. Ajuste a hora quando o horário do voo for confirmado. */
  chegada: {
    ano: 2027,
    mes: 8,
    dia: 23,
    hora: 0,
    minuto: 0,
    segundo: 0,
    /** Fuso IANA — o horário de verão é resolvido automaticamente pelo Luxon. */
    fuso: "America/Sao_Paulo",
  },

  /**
   * Início da espera, usado para posicionar o aviãozinho na rota.
   * Formato ISO (ex.: "2026-08-01"). Se ficar vazio, usa a data da primeira abertura do app.
   */
  inicioDaEspera: "" as string,

  nomes: {
    ela: "Gabi",
    ele: "Pedro",
  },

  rota: {
    origem: "Nova York",
    destino: "Brasil",
  },

  textos: {
    titulo: "Até Você",
    manchete: ["A cada segundo,", "mais perto de"],
    mancheteDestaque: "você",
    apoio: "Contando os dias para ter você aqui de novo.",
    botaoCarta: "Uma mensagem para você",
    reencontro: [
      "Finalmente, você.",
      "Hoje é o dia do nosso abraço.",
      "Bem-vinda de volta, meu amor.",
    ],
  },

  /** A carta. Cada item é um parágrafo; quebras de linha dentro do texto são respeitadas. */
  carta: {
    saudacao: "Gabi,",
    paragrafos: [
      "Tem dias em que a distância parece maior.\nMas gosto de lembrar que, a cada amanhecer,\nfalta um pouco menos para o nosso abraço.",
      "E quando esse dia chegar, quero esquecer\npor um instante todo o tempo que esperamos.",
      "Eu te amo.",
    ],
    assinatura: "Pedro.",
  },
} as const;
