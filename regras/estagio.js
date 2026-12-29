// Regras do estagiário e dos estágios dele. Cada ficha é um estágio com os dados da pessoa, que pode ter mais de um.
import { ESTUDO } from './campos.js?v=65';
import { ENCERRADOS } from './opcoes.js?v=65';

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
