/**
 * As 24 surpresas do calendário (1 a 24 de dezembro de 2026) e a mensagem
 * de encerramento. Ficam no servidor: o browser só recebe o texto de uma
 * janela quando ela já está desbloqueada para o utilizador autenticado.
 */
import type { Surprise } from '../../shared/types.ts'

/** Mostrada aos colaboradores a partir do dia de encerramento (29 de dezembro). */
export const CLOSING_MESSAGE: string[] = [
  "O calendário do advento de 2026 terminou.",
  "Um novo ano não precisa de começar com tudo definido, basta começar com vontade de fazer coisas boas.",
  "Até ao próximo Natal! E Feliz Ano Novo!",
]

export const SURPRISES: Surprise[] = [
  {
    day: 1,
    category: "boasvindas",
    title: "A primeira janela",
    message: "Bem-vindo ao calendário do advento do Data CoLAB! Até ao Natal, abre-se uma janela nova todos os dias. Umas trazem um desafio, outras uma curiosidade, outras apenas um sorriso.\n\nO calendário começou num feriado, por isso hoje abres duas janelas: esta e a do dia 2.",
    extra: { label: "Como funciona", text: "Uma janela por dia, sem espreitar as seguintes. As janelas de feriados e fins de semana ficam à tua espera até ao dia de trabalho seguinte. A última, a de 24, fica disponível até segunda-feira, dia 28. O link está sempre no grupo do Data CoLAB, no Teams." },
  },
  {
    day: 2,
    category: "pausa",
    title: "De volta, com foco",
    message: "Depois do feriado, a caixa de entrada está cheia. O segredo é começar pelo que mais importa.",
    extra: { label: "Experimenta", text: "Escreve três prioridades para hoje e começa pela primeira." },
  },
  {
    day: 3,
    category: "desafio",
    title: "Véspera de encontro",
    message: "Amanhã encontramo-nos todos. O desafio de hoje é deixar o trabalho arrumado, para amanhã poderes estar lá por inteiro.",
  },
  {
    day: 4,
    category: "encontro",
    title: "Hoje é o nosso dia",
    message: "Hoje não há secretárias, há encontro, há conversas, há partilhas e esperemos que muitos sorrisos. A partir das 10h00 há welcome coffee no Axis Porto Business & SPA Hotel e, desta vez, o café vem com a equipa toda.",
    extra: { label: "Desafio", text: "Ao almoço, senta-te ao lado de alguém com quem quase nunca falas." },
  },
  {
    day: 5,
    category: "curiosidade",
    title: "Giz na porta",
    message: "Os primeiros calendários de advento impressos surgiram na Alemanha no início do século XX. Antes disso, muitas famílias contavam os dias com riscos de giz na porta.",
    extra: { label: "Moral da história", text: "Contar os dias até à chegada de algo bom é uma tradição antiga." },
  },
  {
    day: 6,
    category: "desejo",
    title: "Um desejo",
    message: "Escreve um desejo para 2027 que seja só para ti",
    extra: { label: "Sugestões", text: "Mais gargalhadas por semana. Um livro por mês. Almoços longe do ecrã." },
  },
  {
    day: 7,
    category: "pausa",
    title: "Dez minutos lá fora",
    message: "Dez minutos lá fora valem mais do que dez separadores abertos.",
    extra: { label: "Experimenta", text: "Na pausa de almoço, sai sem telemóvel. Repara em três coisas que nunca tinhas visto no caminho de sempre." },
  },
  {
    day: 8,
    category: "desejo",
    title: "Pessoas inspiradoras",
    message: "Em 2027, que não faltem projetos interessantes e pessoas inspiradoras.",
    extra: { label: "Para pensar", text: "Quem te inspirou este ano? Talvez valha a pena dizer-lho." },
  },
  {
    day: 9,
    category: "humor",
    title: "Modo Natal",
    message: "Põe uma coisa natalícia na tua secretária: um gorro, uma bola, uma estrela de papel. Qualquer coisa serve.",
    extra: { label: "Comprovativo", text: "Tira uma foto e envia-a para o chat do Data CoLAB. Sem foto, a decoração não conta." },
  },
  {
    day: 10,
    category: "desafio",
    title: "Um obrigado escrito",
    message: "Agradece a alguém, por escrito, por algo que fez por ti este ano.",
    extra: { label: "Bónus", text: "Sê específico. «Obrigado pela ajuda» é simpático; «obrigado por reveres aquele relatório comigo» é inesquecível." },
  },
  {
    day: 11,
    category: "desafio",
    title: "O meu posto",
    message: "Tira cinco minutos para arrumar a tua secretária, seja no escritório ou em casa: papéis, canecas, cabos e aquele post-it de outubro.",
    extra: { label: "Partilha se quiseres", text: "Uma foto do «antes e depois» no chat do Data CoLAB será muito aplaudida, mas não é obrigatória. A secretária arrumada já é o prémio." },
  },
  {
    day: 12,
    category: "curiosidade",
    title: "Bolo-rei",
    message: "O bolo-rei chegou a Lisboa no século XIX, pela mão da Confeitaria Nacional, inspirado numa receita francesa. Desde então, a discussão sobre as frutas cristalizadas nunca mais parou.",
    extra: { label: "Posição oficial", text: "Este calendário não tem posição sobre as frutas. Tem apetite." },
    ps: "P.s. Que a fava do bolo-rei calhe sempre a outra pessoa.",
  },
  {
    day: 13,
    category: "curiosidade",
    title: "O rei da consoada",
    message: "Na consoada portuguesa o bacalhau é rei. A tradição de não comer carne na véspera de Natal ajudou a sentá-lo à mesa — e ele nunca mais se levantou.",
    extra: { label: "Facto não verificado", text: "Diz-se que há uma receita de bacalhau para cada dia do ano. Ninguém confirmou, mas toda a gente se oferece para testar." },
  },
  {
    day: 14,
    category: "desafio",
    title: "Dez separadores",
    message: "Arruma a secretária digital: fecha dez separadores. Ninguém vai sentir a falta deles.",
    extra: { label: "Nível avançado", text: "Esvazia a pasta «Transferências». Coragem." },
  },
  {
    day: 15,
    category: "pausa",
    title: "Jantar sem pressa",
    message: "O desafio de hoje é ao jantar: mesa posta, ecrãs longe e ninguém a espreitar o telemóvel «só um bocadinho».",
    extra: { label: "Experimenta", text: "Combina um jantar com amigos que não vês há muito tempo. Dezembro é a desculpa perfeita." },
  },
  {
    day: 16,
    category: "recompensa",
    title: "Cinco minutos de balanço",
    message: "Vale cinco minutos para pensar no que correu bem este ano.",
    extra: { label: "Como usar", text: "Escolhe uma conquista tua de 2026, por pequena que seja, e guarda-a para a avaliação de fim de ano." },
  },
  {
    day: 17,
    category: "humor",
    title: "Dicionário de dezembro",
    message: "«Vemos isso em janeiro»: a frase mais dita do mês.",
    extra: { label: "Declaração", text: "Este calendário não a usa. A janela de amanhã abre amanhã." },
  },
  {
    day: 18,
    category: "desafio",
    title: "A banda sonora da equipa",
    message: "Partilha no chat do Data CoLAB uma música de que gostes. Pode ser natalícia ou não ter nada a ver.",
    extra: { label: "Objetivo", text: "No fim do dia, temos a playlist da equipa." },
  },
  {
    day: 19,
    category: "desafio",
    title: "A tua atenção",
    message: "Nem todos os presentes vêm embrulhados. Alguns são tempo, presença, amizade e momentos que ficam.",
    extra: { label: "Desafio", text: "Hoje, oferece a alguém um pouco daquilo que não se compra: a tua atenção." },
  },
  {
    day: 20,
    category: "curiosidade",
    title: "O dia mais curto",
    message: "Amanhã acontece o solstício de inverno: o dia mais curto do ano no hemisfério norte. A partir daí, cada dia traz um pouco mais de luz.",
    extra: { label: "Consequência prática", text: "Às cinco já é de noite, por isso ir para o sofá logo ao chegar a casa é oficialmente justificado." },
  },
  {
    day: 21,
    category: "humor",
    title: "Oficialmente inverno",
    message: "Hoje começa oficialmente o inverno, e com ele a guerra do ar condicionado: uns querem 25 graus, outros abrem a janela.",
    extra: { label: "Solução diplomática", text: "Camadas de roupa. Muitas camadas." },
  },
  {
    day: 22,
    category: "desafio",
    title: "Um filme para as férias",
    message: "Partilha no chat do Data CoLAB um filme de que gostes. Com as férias à porta, fica feita a lista da equipa.",
    extra: { label: "Bónus", text: "Se for natalício, ainda melhor." },
  },
  {
    day: 23,
    category: "recompensa",
    title: "Nota para janeiro",
    message: "Antes de ires de férias, deixa uma nota a ti próprio: onde ficaste e o que vem a seguir.",
    extra: { label: "Porquê", text: "O teu eu, do futuro, vai agradecer-te." },
  },
  {
    day: 24,
    category: "natal",
    title: "O bom presente",
    message: "Que este Natal traga os presentes que não vêm embrulhados: tempo, presença e momentos que ficam.",
    extra: { label: "Obrigado", text: "Por teres aberto as janelas até aqui, e por cada dia deste ano em equipa. Feliz Natal, de todo o Data CoLAB." },
  },
]
