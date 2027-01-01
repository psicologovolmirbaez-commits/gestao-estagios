// Regras do estagiário e dos estágios dele. Cada ficha é um estágio com os dados da pessoa, que pode ter mais de um.
import { ATIVIDADES, ESTUDO } from './campos.js?v=86';
import { situacao, supervisaoVale } from './atendimento.js?v=86';
import { ENCERRADOS } from './opcoes.js?v=86';

// No básico o estagiário acompanha o atendimento; no específico, atende.
export const papel = e => (/básico/i.test(e?.tipo || '') ? 'acompanha' : 'atende');
export const estagiosDe = (estagiarios, x) => estagiarios.filter(e => e.pessoa === x.pessoa).sort((a, b) => (a.inicio || '9').localeCompare(b.inicio || '9'));
export const ordemDe = (estagiarios, x) => {
  const l = estagiosDe(estagiarios, x);
  return l.length > 1 ? `${l.findIndex(e => e.id === x.id) + 1}º estágio` : '';
};
// Só para quem já saiu e não tem outro estágio aberto.
export const podeNovo = (estagiarios, x) => ENCERRADOS.includes(x.status) && estagiosDe(estagiarios, x).every(e => ENCERRADOS.includes(e.status));

// Há faculdades que não contam estudo e relatórios: essas horas ficam registradas, mas fora do total.
export const contaEstudo = (dados, id) => dados.faculdades.find(f => f.id === dados.estagiarios.find(e => e.id === id)?.faculdade)?.estudo;
// Horas cumpridas: os registros do estagiário e os atendimentos realizados. Com "dia", só as daquela data.
export const horasDe = (dados, id, dia) => {
  const dele = x => x.estagiario === id && (!dia || x.data === dia);
  return (
    dados.horas.filter(h => dele(h) && (h.atividade !== ESTUDO || contaEstudo(dados, id))).reduce((s, h) => s + (+h.horas || 0), 0) +
    dados.atendimentos.filter(a => dele(a) && a.situacao === 'Realizado').reduce((s, a) => s + (+a.duracao || 0) / 60, 0)
  );
};
// As mesmas horas, separadas: [atividade, horas, se entra no total].
export const horasPorAtividade = (dados, id) => {
  const soma = l => l.reduce((s, h) => s + (+h.horas || 0), 0),
    dele = dados.horas.filter(h => h.estagiario === id),
    conta = contaEstudo(dados, id);
  return [
    [
      'Atendimentos da agenda',
      dados.atendimentos.filter(a => a.estagiario === id && a.situacao === 'Realizado').reduce((s, a) => s + (+a.duracao || 0) / 60, 0),
      true,
    ],
    ...ATIVIDADES.map(a => [a, soma(dele.filter(h => h.atividade === a)), a !== ESTUDO || !!conta]),
  ];
};
// Depois do encerramento, o aluno ainda entra por três semanas. Quem grava a data é o banco (public.estagiario_encerrar).
export const DIAS_DE_ACESSO = 21;
// Limites da Lei 11.788, artigos 9º e 11. Só avisam: quem decide é o administrador.
const ANOS_NO_LOCAL = 2,
  POR_SUPERVISOR = 10;
const umDia = 864e5,
  utc = d => new Date(d + 'T00:00Z');
const maisMeses = (d, n) => {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + n);
  // 29 de fevereiro e dia 31 não passam para o mês seguinte.
  if (x.getUTCDate() !== d.getUTCDate()) x.setUTCDate(0);
  return x;
};
// Soma os estágios que a pessoa já encerrou com o período informado, nas duas clínicas. Terminar no mesmo dia do mês em que começou ainda são dois anos.
export const avisoDoisAnos = (estagiarios, x, { inicio, fim }) => {
  if (!inicio || !fim || fim < inicio) return '';
  const antes = estagiosDe(estagiarios, x)
      .map(e => [e.inicio, e.encerrado || e.fim, e])
      .filter(([de, ate, e]) => e.id !== x.id && ENCERRADOS.includes(e.status) && de && ate >= de)
      .reduce((s, [de, ate]) => s + (utc(ate) - utc(de)) / umDia + 1, 0),
    de = new Date(utc(inicio) - antes * umDia),
    ate = utc(fim);
  if (ate <= maisMeses(de, ANOS_NO_LOCAL * 12)) return '';
  let n = ANOS_NO_LOCAL * 12;
  while (maisMeses(de, n + 1) <= ate) n++;
  const conta = (q, um, varios) => q && `${q} ${q === 1 ? um : varios}`,
    dias = (ate - maisMeses(de, n)) / umDia,
    tempo = [conta(Math.floor(n / 12), 'ano', 'anos'), conta(n % 12, 'mês', 'meses') || (n % 12 === 0 && conta(dias, 'dia', 'dias'))].filter(Boolean).join(' e ');
  return `Com este término, são ${tempo} de estágio${antes ? ', somando os anteriores' : ''}. A lei permite até ${ANOS_NO_LOCAL} anos, exceto para estagiário com deficiência.`;
};
export const avisoDezAtivos = estagiarios => {
  const n = estagiarios.filter(e => e.status === 'Ativo').length;
  return n < POR_SUPERVISOR ? '' : `Já há ${n} estagiários ativos. A lei permite até ${POR_SUPERVISOR} por supervisor.`;
};
// [quantos, um, vários], sem os que não têm nenhum: "2 atendimentos e 1 supervisão".
const conta = (...l) =>
  l
    .filter(([n]) => n)
    .map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`)
    .join(' e ');
// Avisa quando há horas ou atendimentos realizados antes do início ou depois do término real. Não impede: a data pode estar certa e o registro, errado.
const foraDoEstagio = (dados, id, fora, depois) => {
  const l = l => l.filter(x => x.estagiario === id && fora(x.data)),
    h = l(dados.horas),
    a = l(dados.atendimentos).filter(x => x.situacao === 'Realizado'),
    n = h.length + a.length;
  if (!n) return '';
  const datas = [...h, ...a].map(x => x.data).sort(),
    data = depois ? datas.at(-1) : datas[0];
  return `Há ${conta([h.length, 'registro de horas', 'registros de horas'], [a.length, 'atendimento realizado', 'atendimentos realizados'])} ${depois ? 'depois' : 'antes'} desta data. ${n === 1 ? 'É de' : `O ${depois ? 'último' : 'primeiro'} é de`} ${data.split('-').reverse().join('/')}. ${n === 1 ? 'Continua' : 'Continuam'} no histórico e no total de horas.`;
};
export const avisoDepoisDoTermino = (dados, id, data) => (data ? foraDoEstagio(dados, id, d => d > data, true) : '');
export const avisoAntesDoInicio = (dados, id, data) => (data ? foraDoEstagio(dados, id, d => d < data) : '');
// Ao mudar a clínica do estagiário, o que ainda vai acontecer na antiga. Só avisa: pode ser combinado que continue lá.
export const avisoOutraClinica = (dados, id, clinica) => {
  const vem = l => l.filter(x => x.estagiario === id && x.clinica !== clinica && situacao({ ...x, situacao: '' }) === 'Agendado'),
    a = vem(dados.atendimentos).filter(x => x.situacao !== 'Cancelado'),
    s = vem(dados.supervisoes).filter(supervisaoVale),
    l = [...a, ...s].sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
  if (!clinica || !l.length) return '';
  return `Há ${conta([a.length, 'atendimento', 'atendimentos'], [s.length, 'supervisão', 'supervisões'])} em ${l[0].clinica} de hoje em diante. ${l.length === 1 ? 'É em' : 'O próximo é em'} ${l[0].data.split('-').reverse().join('/')}. ${l.length === 1 ? 'Continua' : 'Continuam'} lá até você remarcar ou cancelar.`;
};
// O mesmo, com o que o estagiário lê do banco: os registros dele e a semana, que traz os atendimentos de hoje. É para o aviso da carga horária.
export const cumpridas = (lidas, semana, hoje) => {
  const vale = lidas.registros.filter(x => lidas.estudo !== false || x.atividade !== ESTUDO),
    soma = l => l.reduce((s, x) => s + +x.horas, 0);
  return {
    total: (+lidas.atendimentos || 0) + soma(vale),
    hoje:
      soma(vale.filter(x => x.data === hoje)) +
      semana.atendimentos.filter(a => a.data === hoje && a.situacao === 'Realizado').reduce((s, a) => s + (+a.duracao || 0) / 60, 0),
  };
};

// Primeiro nome. Com outro estagiário ativo de mesmo primeiro nome, em qualquer clínica, entra o sobrenome e, se ainda assim repetir, o nome inteiro.
export const nomeCurto = (estagiarios, e) => {
  const outros = estagiarios.filter(o => o.status === 'Ativo' && o.pessoa !== e.pessoa);
  const partes = x => x.nome.trim().split(/\s+/);
  const primeiro = x => partes(x)[0];
  const comSobrenome = x => [...new Set([primeiro(x), partes(x).at(-1)])].join(' ');
  const repete = f => outros.some(o => f(o) === f(e));
  return !repete(primeiro) ? primeiro(e) : !repete(comSobrenome) ? comSobrenome(e) : e.nome;
};

// O e-mail liga a conta Google à ficha, então só pode estar em uma pessoa. O banco confere de novo (índice registros_email_unico).
export const mesmoEmail = t => (t || '').trim().toLowerCase();
export const emailRepetido = (estagiarios, id, x) => {
  const m = mesmoEmail(x.email);
  const y = m && estagiarios.find(e => e.id !== id && mesmoEmail(e.email) === m && (!id || e.pessoa !== x.pessoa));
  return y ? { m: `Este e-mail já está na ficha de ${y.nome}.` } : null;
};
