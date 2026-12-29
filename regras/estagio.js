// Regras do estagiário e dos estágios dele. Cada ficha é um estágio com os dados da pessoa, que pode ter mais de um.
import { ATIVIDADES, ESTUDO } from './campos.js?v=76';
import { ENCERRADOS } from './opcoes.js?v=76';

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
// Avisa quando há horas ou atendimentos realizados depois do término real. Não impede: a data pode estar certa e o registro, errado.
export const avisoDepoisDoTermino = (dados, id, data) => {
  if (!data) return '';
  const depois = l => l.filter(x => x.estagiario === id && x.data > data),
    h = depois(dados.horas),
    a = depois(dados.atendimentos).filter(x => x.situacao === 'Realizado'),
    n = h.length + a.length;
  if (!n) return '';
  const partes = [
      h.length && (h.length === 1 ? '1 registro de horas' : h.length + ' registros de horas'),
      a.length && (a.length === 1 ? '1 atendimento realizado' : a.length + ' atendimentos realizados'),
    ].filter(Boolean),
    ultimo = [...h, ...a].reduce((m, x) => (x.data > m ? x.data : m), '');
  return `Há ${partes.join(' e ')} depois desta data. ${n === 1 ? 'É de' : 'O último é de'} ${ultimo.split('-').reverse().join('/')}. ${n === 1 ? 'Continua' : 'Continuam'} no histórico e no total de horas.`;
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
