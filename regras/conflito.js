// Conflitos da agenda. Estas regras avisam antes de enviar. Quem decide é o banco: mudou aqui, mude também privado.choque.
// "agenda" traz { dados, nome, responsavel }: os cadastros, a função que devolve o nome de um deles e o nome do psicólogo responsável.

import { situacao } from './atendimento.js?v=84';

// Ninguém fica em dois atendimentos ao mesmo tempo, em nenhuma das clínicas. Na mesma clínica, começar no minuto em que outro termina vale.
// Entre clínicas, precisa sobrar TROCA minutos. Cancelado não ocupa horário.
export const TROCA = 60; // O mesmo de privado.troca no banco.
const dataBr = d => d.split('-').reverse().join('/');
const faixa = a => {
  const i = new Date(a.data + 'T' + a.hora).getTime();
  return [i, i + (+a.duracao || 0) * 6e4];
};
const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const psi = nome => ['psi:' + nome.trim().toLowerCase(), nome];
// Com estagiário, o psicólogo só fica livre quando a marcação "participa" é retirada.
const pessoas = (nome, a) => [
  ...(a.estagiario ? [[a.estagiario, nome('estagiarios', a.estagiario)]] : []),
  ...(!a.estagiario || a.participa ? [psi(a.psicologo)] : []),
];
const pessoasSup = ({ nome, responsavel }, s) => [[s.estagiario, nome('estagiarios', s.estagiario)], psi(responsavel)];
// Supervisão on-line fica sem local, porque não exige deslocamento.
const localSup = s => (s.forma === 'On-line' ? '' : s.clinica);
// O que já ocupa as pessoas. Reunião não entra: ela nunca impede, só avisa, em avisoReuniao().
const ocupacoes = ({ dados, nome, responsavel }) => [
  ...dados.atendimentos
    .filter(a => a.situacao !== 'Cancelado')
    .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora))
    .map(a => ({ ...a, tipoDe: 'atendimento', local: a.clinica, gente: pessoas(nome, a), onde: 'no atendimento de ' + nome('pacientes', a.paciente) })),
  ...dados.supervisoes
    .filter(s => s.situacao === 'Confirmada')
    .map(s => ({
      ...s,
      tipoDe: 'supervisão',
      local: localSup(s),
      gente: pessoasSup({ nome, responsavel }, s),
      onde: 'na supervisão de ' + nome('estagiarios', s.estagiario),
    })),
];
// "junto" quando os horários se cruzam, "perto" quando falta tempo entre as clínicas, ou nada.
const encontro = (x, a) => {
  const [i, f] = faixa(x),
    [j, g] = faixa(a),
    folga = !a.local || !x.local || a.local === x.local ? 0 : TROCA * 6e4;
  return i < g && j < f ? 'junto' : i < g + folga && j < f + folga ? 'perto' : '';
};

// Devolve { m: aviso } ou nada. "curto" é o mesmo aviso sem a data, para a lista de datas da repetição.
// "id" é o do próprio cadastro, que não conflita com ele mesmo.
export function conflito(agenda, id, x, c = 'atendimentos') {
  const { nome } = agenda,
    sup = c === 'supervisoes',
    local = sup ? localSup(x) : x.clinica,
    eu = sup ? pessoasSup(agenda, x) : pessoas(nome, x);
  if (!(+x.duracao > 0)) return { m: 'A duração precisa ser maior que zero.' };
  if (sup ? x.situacao !== 'Confirmada' : x.situacao === 'Cancelado') return;
  for (const a of ocupacoes(agenda)) {
    if (a.id === id) continue;
    const e = encontro({ ...x, local }, a);
    if (!e) continue;
    const [j, g] = faixa(a),
      junto = e === 'junto',
      onde = `das ${hora(j)} às ${hora(g)}, ${a.local ? 'em ' + a.local : 'on-line'}.${junto ? '' : ` Entre uma clínica e outra, deixe pelo menos ${TROCA} minutos.`}`,
      quando = `em ${dataBr(a.data)}, ${onde}`,
      curto = q => `${q}${a.data === x.data ? '' : ' em ' + dataBr(a.data).slice(0, 5)}, ${onde}`,
      txt = junto ? 'Conflito de horário' : 'Intervalo curto entre as clínicas';
    if (!sup && a.paciente && a.paciente === x.paciente) {
      const com = pessoas(nome, a)
        .map(p => p[1])
        .join(' e ');
      const q = `${nome('pacientes', a.paciente)} já tem atendimento com ${com}`;
      return { m: `${txt}: ${q} ${quando}`, curto: curto(q) };
    }
    const p = a.gente.find(p => eu.some(y => y[0] === p[0]));
    if (p) return { m: `${txt}: ${p[1]} já está ${a.onde} ${quando}`, curto: curto(`${p[1]} já está ${a.onde}`) };
  }
}

const lista = l => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : (l[0] ?? ''));
// Reunião não tem hora certa para acabar e pode ser marcada em uma emergência, por isso só avisa. Sem duração informada, conta 1 hora.
const comoReuniao = ({ nome, responsavel }, r) => ({
  ...r,
  tipoDe: 'reunião',
  duracao: +r.duracao || 60,
  local: r.clinica,
  gente: [...(r.presentes || []).map(i => [i, nome('estagiarios', i)]), psi(responsavel)],
});
// Texto do aviso, ou vazio. Vale para os dois lados: o atendimento ou a supervisão no horário de uma reunião, e a reunião no horário de outros compromissos.
export function avisoReuniao(agenda, c, id, x) {
  if (!x.data || !x.hora || ['Cancelado', 'Cancelada', 'Recusada'].includes(x.situacao)) return '';
  const reunioes = agenda.dados.reunioes.filter(r => r.hora && !(c === 'reunioes' && r.id === id)).map(r => comoReuniao(agenda, r)),
    eu =
      c === 'reunioes'
        ? comoReuniao(agenda, x)
        : { ...x, local: c === 'supervisoes' ? localSup(x) : x.clinica, gente: c === 'supervisoes' ? pessoasSup(agenda, x) : pessoas(agenda.nome, x) };
  const l = (c === 'reunioes' ? [...ocupacoes(agenda), ...reunioes] : reunioes)
    .map(a => ({ ...a, e: encontro(eu, a), quem: a.gente.filter(p => eu.gente.some(y => y[0] === p[0])).map(p => p[1]) }))
    .filter(a => a.e && a.quem.length)
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  if (!l.length) return '';
  const dia = a => (a.data === x.data ? '' : ` em ${dataBr(a.data)}`),
    onde = a => (a.local ? 'em ' + a.local : 'on-line'),
    perto = l.some(a => a.e === 'perto') ? ` Entre uma clínica e outra, o ideal são ${TROCA} minutos.` : '';
  if (c !== 'reunioes')
    return (
      l
        .map(a => {
          const [i, f] = faixa(a).map(hora),
            r = agenda.dados.reunioes.find(y => y.id === a.id);
          return `${lista(a.quem)} ${a.quem.length > 1 ? 'têm' : 'tem'} reunião ${a.tipo.toLowerCase()}${dia(a) || ' neste dia'} ${+r.duracao ? `das ${i} às ${f}, ${onde(a)}` : `às ${i}, ${onde(a)}, sem duração informada`}.`;
        })
        .join(' ') + perto
    );
  // Junta os compromissos iguais: "atendimentos de Fulano às 14:00 e às 15:00, em Canoas".
  const grupos = new Map();
  for (const a of l) {
    const k = [a.tipoDe, a.quem, a.local, a.data].join('|');
    grupos.set(k, [...(grupos.get(k) || []), a]);
  }
  const plural = { atendimento: 'atendimentos', supervisão: 'supervisões', reunião: 'reuniões' },
    texto = [...grupos.values()].map(
      g => `${g.length > 1 ? plural[g[0].tipoDe] : g[0].tipoDe} de ${lista(g[0].quem)}${dia(g[0])} ${lista(g.map(a => 'às ' + a.hora))}, ${onde(g[0])}`,
    );
  return `Já há ${l.length === 1 ? 'um compromisso' : l.length + ' compromissos'} ${perto ? 'neste horário ou perto dele' : 'neste horário'}: ${texto.join('; ')}.${perto}`;
}

// O compromisso só volta para a agenda com paciente em tratamento e estagiário ativo. Vale para o cancelado, o recusado e o que já passou e teve a data mudada para a frente.
// O que continua no passado pode ser corrigido à vontade. Mudou aqui, mude também privado.conferir_reativacao no banco.
const naAgenda = x => !['Cancelado', 'Cancelada', 'Recusada'].includes(x.situacao) && situacao({ ...x, situacao: '' }) === 'Agendado';
export function conferePessoas({ dados }, c, id, x) {
  const antes = id && dados[c].find(y => y.id === id);
  if (!antes || naAgenda(antes) || !naAgenda(x)) return;
  const o = c === 'atendimentos' ? 'Este atendimento' : 'Esta supervisão';
  if (c === 'atendimentos') {
    const p = dados.pacientes.find(p => p.id === x.paciente);
    if (!p) return { m: `O paciente foi excluído. ${o} não pode voltar para a agenda.` };
    if (p.status !== 'Em tratamento') return { m: `O paciente não está mais em tratamento. ${o} não pode voltar para a agenda.` };
  }
  if (x.estagiario && dados.estagiarios.find(e => e.id === x.estagiario)?.status !== 'Ativo')
    return { m: `O estagiário não está mais ativo. ${o} não pode voltar para a agenda com ele.` };
}

// O atendimento nunca vem antes do início do tratamento (o mesmo dia vale).
export function confereAgenda(agenda, c, id, x) {
  const { dados } = agenda;
  if (c === 'supervisoes') return conferePessoas(agenda, c, id, x) || conflito(agenda, id, x, c);
  if (c === 'atendimentos') {
    const p = dados.pacientes.find(p => p.id === x.paciente);
    if (!p) return;
    if (!p.inicio) return { m: `Preencha o início do tratamento na ficha de ${p.nome} antes de marcar o atendimento.` };
    if (x.data < p.inicio) return { m: `A data do atendimento não pode ser anterior ao início do tratamento, ${dataBr(p.inicio)}.` };
    return conferePessoas(agenda, c, id, x) || conflito(agenda, id, x);
  }
  if (c === 'pacientes' && id) {
    const [primeiro] = dados.atendimentos
      .filter(a => a.paciente === id && a.data < x.inicio)
      .map(a => a.data)
      .sort();
    if (primeiro) return { m: `O início do tratamento não pode ser depois de um atendimento já registrado. O primeiro é de ${dataBr(primeiro)}.` };
  }
}
