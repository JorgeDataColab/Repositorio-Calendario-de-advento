/**
 * As 24 surpresas do calendário.
 * Ficam no servidor: o browser só recebe o texto de uma janela
 * quando ela já está desbloqueada para o utilizador autenticado.
 */
import type { Surprise } from '../../shared/types.ts'

export const SURPRISES: Surprise[] = [
  {
    day: 1,
    category: 'boasvindas',
    title: 'Bem-vindo ao calendário',
    message:
      'Bem-vindo ao calendário do advento! Durante 24 dias há uma porta nova à tua espera. Umas vezes traz uma pausa, outras um desafio, outras só um sorriso. Hoje é feriado, por isso a primeira porta é fácil: não fazer nada urgente.',
    extra: { label: 'Como funciona', text: 'Uma porta por dia, sem espreitar as seguintes. Os chocolates ficam por tua conta.' },
  },
  {
    day: 2,
    category: 'pausa',
    title: 'De volta, com calma',
    message: 'Ontem foi feriado e hoje a caixa de entrada acha que é tudo para ontem. Não é. Nem tudo é urgente.',
    extra: { label: 'Experimenta', text: 'Escreve num papel só três prioridades para hoje. O resto pode esperar pela porta de amanhã.' },
  },
  {
    day: 3,
    category: 'curiosidade',
    title: 'Giz na porta',
    message:
      'Os primeiros calendários de advento impressos surgiram na Alemanha no início do século XX. Antes disso, muitas famílias contavam os dias com riscos de giz na porta.',
    extra: { label: 'Moral da história', text: 'Contar os dias até algo bom é uma tradição antiga. Contar os dias até sexta também.' },
  },
  {
    day: 4,
    category: 'criatividade',
    title: 'Espaço para respirar',
    message: 'Uma boa ideia também precisa de espaço para respirar.',
    extra: { label: 'Experimenta', text: 'Bloqueia 30 minutos na agenda com o título «Pensar». Defende-os como se fossem uma reunião com o CEO.' },
  },
  {
    day: 5,
    category: 'desafio',
    title: 'Sem email ao sábado',
    message: 'Hoje é sábado. O objetivo é chegar às 18h sem abrir o email.',
    extra: { label: 'Dica', text: 'Se a vontade apertar, escreve o rascunho e agenda o envio para segunda às 9h. Também conta como vitória.' },
  },
  {
    day: 6,
    category: 'humor',
    title: '«Só uma pergunta rápida»',
    message: '«Só uma pergunta rápida» é a frase mais longa do ano. Ao domingo, a resposta rápida é: «segunda-feira».',
    extra: { label: 'Desafio', text: 'Silencia o chat do trabalho até amanhã de manhã.' },
  },
  {
    day: 7,
    category: 'pausa',
    title: 'Dez minutos lá fora',
    message: 'Dez minutos lá fora valem mais do que dez separadores abertos.',
    extra: { label: 'Experimenta', text: 'Sai sem telemóvel. Repara em três coisas que nunca tinhas visto no caminho de sempre.' },
  },
  {
    day: 8,
    category: 'desejo',
    title: 'Pessoas inspiradoras',
    message: 'Em 2027, que não faltem projetos interessantes e pessoas inspiradoras.',
    extra: { label: 'Para pensar', text: 'Quem te inspirou este ano? Talvez valha a pena dizer-lho.' },
  },
  {
    day: 9,
    category: 'curiosidade',
    title: 'Bolo-rei',
    message:
      'O bolo-rei chegou a Lisboa no século XIX, pela mão da Confeitaria Nacional, inspirado numa receita francesa. Desde então, a discussão sobre as frutas cristalizadas nunca mais parou.',
    extra: { label: 'Posição oficial', text: 'Este calendário mantém-se neutro. Mas aceita a fatia.' },
  },
  {
    day: 10,
    category: 'desafio',
    title: 'Um obrigado escrito',
    message: 'Agradece a alguém, por escrito, por algo que fez por ti este ano.',
    extra: { label: 'Bónus', text: 'Sê específico. «Obrigado pela ajuda» é simpático; «obrigado por aquela terça-feira» é inesquecível.' },
  },
  {
    day: 11,
    category: 'criatividade',
    title: 'Outra janela',
    message: 'Muda de lugar. Às vezes uma ideia nova só precisa de outra janela.',
    extra: { label: 'Experimenta', text: 'Trabalha uma hora noutro sítio: outra sala, um café, a varanda. Repara no que muda.' },
  },
  {
    day: 12,
    category: 'humor',
    title: 'Podia ter sido um café',
    message: 'Esta semana houve reuniões que podiam ter sido um email. Hoje é sábado, por isso só há cafés.',
    extra: { label: 'Desafio', text: 'Liga a alguém de quem gostas em vez de mandares mensagem. Cinco minutos chegam.' },
  },
  {
    day: 13,
    category: 'pausa',
    title: 'Respirar em quadrado',
    message: 'Inspira em quatro tempos. Segura quatro. Expira quatro. Espera quatro. Repete. Os relatórios aguardam até segunda.',
    extra: { label: 'Quando usar', text: 'Domingo à noite, quando a cabeça começar a planear a semana. Sim, nessa altura.' },
  },
  {
    day: 14,
    category: 'desejo',
    title: 'Um desejo sem KPI',
    message: 'Escreve um desejo para 2027 que não caiba num KPI.',
    extra: { label: 'Sugestões', text: 'Mais gargalhadas por semana. Um livro por mês. Almoços longe do ecrã.' },
  },
  {
    day: 15,
    category: 'curiosidade',
    title: 'O rei da consoada',
    message:
      'Na consoada portuguesa o bacalhau é rei. A tradição de não comer carne na véspera de Natal ajudou a sentá-lo à mesa — e nunca mais se levantou.',
    extra: { label: 'Facto não verificado', text: 'Há tantas receitas de bacalhau como reuniões de alinhamento em dezembro.' },
  },
  {
    day: 16,
    category: 'recompensa',
    title: 'Vale: tarde sem notificações',
    message: 'Vale uma tarde sem notificações. Válido hoje. Renovável em 2027.',
    extra: { label: 'Como usar', text: 'Modo de foco ligado, estado «a concentrar-me», e a consciência tranquila.' },
  },
  {
    day: 17,
    category: 'humor',
    title: 'Estado real',
    message: 'Estado no chat: «a trabalhar com foco». Estado real: a pensar nas rabanadas.',
    extra: { label: 'Declaração', text: 'Ambos os estados são válidos e podem coexistir.' },
  },
  {
    day: 18,
    category: 'criatividade',
    title: 'Ouvir mais',
    message: 'As melhores ideias chegam no duche, a caminhar ou a meio da frase de outra pessoa. Ouve mais.',
    extra: { label: 'Experimenta', text: 'Na próxima conversa, deixa um silêncio de dois segundos antes de responder.' },
  },
  {
    day: 19,
    category: 'desafio',
    title: 'Dez separadores',
    message: 'Arruma a secretária digital: fecha dez separadores. Ninguém vai sentir a falta deles.',
    extra: { label: 'Nível avançado', text: 'Esvazia a pasta «Transferências». Coragem.' },
  },
  {
    day: 20,
    category: 'desejo',
    title: 'Prazos realistas',
    message: 'Que 2027 traga prazos realistas e surpresas boas. Por esta ordem, ou pela outra.',
  },
  {
    day: 21,
    category: 'curiosidade',
    title: 'O dia mais curto',
    message:
      'Por volta de hoje acontece o solstício de inverno: o dia mais curto do ano no hemisfério norte. A partir de agora, cada dia traz um pouco mais de luz.',
    extra: { label: 'Metáfora gratuita', text: 'O mesmo se aplica às caixas de entrada. Eventualmente.' },
  },
  {
    day: 22,
    category: 'pausa',
    title: 'Resposta automática',
    message: 'Ativa a resposta automática. Nem que seja só na tua cabeça.',
    extra: { label: 'Rascunho sugerido', text: '«Estou ausente a recarregar baterias. Voltarei com ideias melhores.»' },
  },
  {
    day: 23,
    category: 'recompensa',
    title: 'Três desejos',
    message: 'Três desejos para 2027: menos pressa, mais propósito e reuniões com hora para acabar.',
    extra: { label: 'Recompensa', text: 'Tens autorização para sair hoje à hora. Assinado: o Calendário.' },
  },
  {
    day: 24,
    category: 'desejo',
    title: 'Feliz Natal',
    message: 'Que 2027 traga mais manhãs calmas do que reuniões urgentes.',
    extra: { label: 'Feliz Natal', text: 'Obrigado por abrires as 24 janelas. Agora fecha o portátil. Esta é a única porta que falta.' },
  },
]
