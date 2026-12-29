// Conflitos da agenda. Estas regras avisam antes de enviar. Quem decide é o banco: mudou aqui, mude também privado.choque.
// "agenda" traz { dados, nome, responsavel }: os cadastros, a função que devolve o nome de um deles e o nome do psicólogo responsável.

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
// O que já ocupa as pessoas. Reunião não tem duração: conta como 1 hora, só para a supervisão.
// Mudou aqui, mude também privado.ocupado no banco.
const ocupacoes = ({ dados, nome, responsavel }, c) => [
  ...dados.atendimentos
    .filter(a => a.situacao !== 'Cancelado')
    .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora))
    .map(a => ({ ...a, local: a.clinica, gente: pessoas(nome, a), onde: 'no atendimento de ' + nome('pacientes', a.paciente) })),
  ...dados.supervisoes
    .filter(s => s.situacao === 'Confirmada')
    .map(s => ({ ...s, local: localSup(s), gente: pessoasSup({ nome, responsavel }, s), onde: 'na supervisão de ' + nome('estagiarios', s.estagiario) })),
  ...(c === 'supervisoes'
    ? dados.reunioes
        .filter(r => r.hora)
        .map(r => ({
          ...r,
          duracao: 60,
          local: r.clinica,
          gente: [psi(responsavel), ...r.presentes.map(i => [i, nome('estagiarios', i)])],
          onde: 'na reunião ' + r.tipo.toLowerCase(),
        }))
    : []),
];

// Devolve { m: aviso } ou nada. "curto" é o mesmo aviso sem a data, para a lista de datas da repetição.
// "id" é o do próprio cadastro, que não conflita com ele mesmo.
export function conflito(agenda, id, x, c = 'atendimentos') {
  const { nome } = agenda,
    sup = c === 'supervisoes',
    local = sup ? localSup(x) : x.clinica,
    eu = sup ? pessoasSup(agenda, x) : pessoas(nome, x);
  if (!(+x.duracao > 0)) return { m: 'A duração precisa ser maior que zero.' };
  if (sup ? x.situacao !== 'Confirmada' : x.situacao === 'Cancelado') return;
  const [i, f] = faixa(x);
  for (const a of ocupacoes(agenda, c)) {
    if (a.id === id) continue;
    const [j, g] = faixa(a),
      folga = !a.local || !local || a.local === local ? 0 : TROCA * 6e4;
    if (!(i < g + folga && j < f + folga)) continue;
    const junto = i < g && j < f,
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

// O atendimento nunca vem antes do início do tratamento (o mesmo dia vale).
export function confereAgenda(agenda, c, id, x) {
  const { dados } = agenda;
  if (c === 'supervisoes') return conflito(agenda, id, x, c);
  if (c === 'atendimentos') {
    const p = dados.pacientes.find(p => p.id === x.paciente);
    if (!p) return;
    if (!p.inicio) return { m: `Preencha o início do tratamento na ficha de ${p.nome} antes de marcar o atendimento.` };
    if (x.data < p.inicio) return { m: `A data do atendimento não pode ser anterior ao início do tratamento, ${dataBr(p.inicio)}.` };
    return conflito(agenda, id, x);
  }
  if (c === 'pacientes' && id) {
    const [primeiro] = dados.atendimentos
      .filter(a => a.paciente === id && a.data < x.inicio)
      .map(a => a.data)
      .sort();
    if (primeiro) return { m: `O início do tratamento não pode ser depois de um atendimento já registrado. O primeiro é de ${dataBr(primeiro)}.` };
  }
}
