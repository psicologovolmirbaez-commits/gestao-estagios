// Toda gravação do administrador passa por aqui: vai para os serviços do banco ou, no exemplo, só muda a memória.
import { agenda, branco } from '../base/cadastros.js?v=85';
import { toast } from '../base/dom.js?v=85';
import { bloqueado, estado, pinta } from '../base/estado.js?v=85';
import { situacao } from '../regras/atendimento.js?v=85';
import { conflito } from '../regras/conflito.js?v=85';
import { mudancaDaSerie, seguintes } from '../regras/repeticao.js?v=85';
import { nomeDoDia } from '../regras/tempo.js?v=85';

export const gravaNoExemplo = (c, id, b) => {
  estado.dados[c] = [...estado.dados[c].filter(y => y.id !== id), ...(b ? [{ ...branco(c), ...(c === 'estagiarios' && { pessoa: id }), ...b, id }] : [])];
  pinta();
};
export const servico = () => {
  if (bloqueado() || !estado.servicos) throw 0;
  return estado.servicos;
};
export async function salva(c, id, x, versao = null) {
  const { id: _, ...b } = x;
  return estado.demo
    ? gravaNoExemplo(c, id, b)
    : c === 'estagiarios'
      ? servico().salvarEstagiario(
          id,
          b,
          versao,
          estado.dados.estagiarios.some(e => e.id !== id && e.pessoa === b.pessoa),
        )
      : servico().salvar(c, id, b, versao);
}
// Excluir um paciente desmarca o que ele ainda tem pela frente. Realizados e faltas ficam, porque contam nas horas e no histórico.
export const aDesmarcar = id => estado.dados.atendimentos.filter(a => a.paciente === id && situacao(a) === 'Agendado').map(a => ({ ...a }));
const cancelaNoExemplo = l => l.forEach(a => gravaNoExemplo('atendimentos', a.id, { ...a, situacao: 'Cancelado' }));
// "cancelar" é quantos atendimentos futuros a pessoa confirmou, quando o paciente deixa o tratamento.
export async function salvaPaciente(id, x, versao, cancelar) {
  const { id: _, ...b } = x;
  if (!estado.demo) return servico().salvarPaciente(id, b, versao, cancelar);
  if (cancelar) cancelaNoExemplo(aDesmarcar(id));
  gravaNoExemplo('pacientes', id, b);
}
export async function repete(x, datas) {
  const { id: _, ...b } = x;
  if (!estado.demo) return servico().repetir(b, datas);
  const serie = (new Set(datas.map(nomeDoDia)).size > 1 ? 'd' : 'r') + crypto.randomUUID();
  datas.forEach(data => gravaNoExemplo('atendimentos', 'i' + crypto.randomUUID(), { ...b, data, serie }));
}
// Muda o atendimento e os seguintes da série. Passa adiante só o que mudou neste, como atendimento_serie_salvar no banco.
export async function salvaSerie(antes, x, versao) {
  const { id: _, ...b } = x;
  if (!estado.demo) return servico().salvarSerie(antes.id, b, versao);
  const muda = mudancaDaSerie(antes, b),
    l = seguintes(estado.dados.atendimentos, antes).map(muda);
  for (const a of l) {
    const c = conflito(
      { ...agenda(), dados: { ...estado.dados, atendimentos: estado.dados.atendimentos.filter(y => y.id === a.id || y.serie !== antes.serie) } },
      a.id,
      a,
    );
    if (c) throw c;
  }
  [{ ...b, id: antes.id }, ...l].forEach(a => gravaNoExemplo('atendimentos', a.id, a));
}
// Devolve quantos saíram e a função que desfaz.
export async function excluiSerie(antes, versao) {
  if (!estado.demo) {
    const n = await servico().excluirSerie(antes.id, versao);
    return [n, () => servico().desfazer('atendimentos', antes.id)];
  }
  const l = [antes, ...seguintes(estado.dados.atendimentos, antes)].map(a => ({ ...a }));
  l.forEach(a => gravaNoExemplo('atendimentos', a.id));
  return [l.length, async () => l.forEach(a => gravaNoExemplo('atendimentos', a.id, a))];
}
// Desfaz uma exclusão e avisa o que não coube mais na agenda.
export async function desfeita(desfaz) {
  try {
    const k = (await desfaz())?.sem_horario;
    if (k)
      toast(
        `Exclusão desfeita. ${k === 1 ? '1 compromisso não voltou, porque o horário foi ocupado' : k + ' compromissos não voltaram, porque os horários foram ocupados'}.`,
      );
  } catch (e) {
    toast(e?.m || FALHA);
  }
}
// Devolve quantos atendimentos foram cancelados e a função que desfaz a exclusão.
export async function exclui(c, id, base, versao, saida) {
  if (!estado.demo) {
    const r = await servico().excluir(c, id, versao, saida);
    return [r.cancelados, () => servico().desfazer(c, id)];
  }
  const desm = c === 'pacientes' ? aDesmarcar(id) : [],
    volta = l => l.forEach(a => gravaNoExemplo('atendimentos', a.id, a));
  volta(desm.map(a => ({ ...a, situacao: 'Cancelado' })));
  gravaNoExemplo(c, id);
  return [
    desm.length,
    async () => {
      gravaNoExemplo(c, id, base);
      volta(desm);
    },
  ];
}
export const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
