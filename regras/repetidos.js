// Cadastros que parecem repetidos. Só avisa: nomes iguais existem, e quem conhece as pessoas decide.
import { simples } from './busca.js?v=74';
import { fh } from './tempo.js?v=74';

// Sem acentos, maiúsculas, pontos nem espaços a mais: "M.S." e "m. s." são o mesmo nome.
export const mesmoNome = t =>
  simples(t)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
// Paciente: nas duas clínicas e em qualquer situação. Faculdade: só o nome.
export function avisoNomeRepetido(c, lista, id, nome) {
  const n = mesmoNome(nome),
    l = n ? lista.filter(x => x.id !== id && mesmoNome(x.nome) === n) : [];
  if (!l.length) return '';
  if (c === 'faculdades') return `Já há uma faculdade com este nome: ${l[0].nome}. Se não for a mesma, pode salvar assim mesmo.`;
  const quais = l.slice(0, 3).map(x => `${x.nome}, em ${x.clinica} (${x.status})`),
    mais = l.length > 3 ? ` e mais ${l.length - 3}` : '';
  return `Já há ${l.length === 1 ? 'paciente' : l.length + ' pacientes'} com este nome: ${quais.join('; ')}${mais}. Se for a mesma pessoa, use a ficha que já existe. Se não for, pode salvar assim mesmo.`;
}
// Registro de horas com a mesma data, a mesma atividade e o mesmo tempo, em minutos.
export function avisoHorasRepetidas(registros, id, { data, atividade, minutos }) {
  if (!data || !atividade || !(minutos > 0)) return '';
  const n = registros.filter(r => r.id !== id && r.data === data && r.atividade === atividade && Math.round(r.horas * 60) === minutos).length;
  return n
    ? `Você já registrou ${fh(minutos / 60)} de “${atividade}” neste dia${n > 1 ? `, ${n} vezes` : ''}. Se foi em outro horário, pode salvar assim mesmo.`
    : '';
}
