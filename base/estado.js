// O que as telas dividem: quem entrou, os dados abertos, a tela e os filtros. Só o que mais de um arquivo usa fica aqui.
export const COLECOES = ['estagiarios', 'faculdades', 'horas', 'pacientes', 'atendimentos', 'supervisoes', 'reunioes', 'estudos'];
export const vazio = () => Object.fromEntries(COLECOES.map(c => [c, []]));
const reais = vazio();
export const estado = {
  // Quem entrou
  adm: true,
  nome: '', // de quem entrou, se for administrador
  responsavel: '', // o nome do psicólogo responsável
  acesso: null, // { ate, encerrado, tipo }, só para o estagiário que já saiu e ainda está no prazo
  previa: false, // o administrador vendo o portal como o estagiário vê
  // Dados. "dados" aponta para os reais ou, no exemplo, para os inventados.
  reais,
  dados: reais,
  demo: false,
  pronto: new Set(), // cadastros que já chegaram
  erro: '',
  antigos: {}, // nomes de cadastros excluídos, que o histórico conhece
  // Ligações com o servidor. Cada uma chega depois do login.
  banco: null,
  servicos: null,
  seguranca: null,
  anexos: null,
  downloads: null,
  ultimaCopia: undefined, // quando saiu a última cópia de segurança: nulo se nunca saiu
  // Tela aberta e filtros
  tela: 'semana',
  semana: 0, // distância da semana atual
  dia: '', // dia aberto no calendário
  clinica: '',
  busca: '',
  filtro: '',
  fase: 'hoje',
  de: null, // { c, id }, o estagiário ou paciente que filtra os atendimentos, vindo da ficha
  assunto: '',
  // Diálogo aberto
  edicao: null, // { c, id, versao, base }, o cadastro no formulário
  ficha: null, // { c, id, versao }, o cadastro só para ver
};
// O estagiário só recebe os materiais de estudo por aqui. O resto dele vem dos serviços próprios.
export const alvo = () => (estado.adm ? COLECOES : ['estudos']);
export const noPortal = () => (!estado.adm && estado.tela === 'estudos') || estado.previa;
export const bloqueado = () => !estado.demo && (!estado.banco || estado.pronto.size < alvo().length);

// Quem muda um dado pede para a tela se refazer, sem precisar conhecer a tela.
let desenha = () => {};
export const aoPintar = f => {
  desenha = f;
};
export const pinta = () => desenha();
